"""Inspect the manifest and native libraries inside an exact release artifact."""
import hashlib
import json
import re
import base64
import struct
import subprocess
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

root = Path(__file__).resolve().parents[1]
target = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'artifacts/MATRIX2-1.0.0.aab'
if not target.is_absolute():
    target = root / target
result = {'file': target.name, 'sha256': hashlib.sha256(target.read_bytes()).hexdigest(), 'native_libraries': [], 'issues': []}
with zipfile.ZipFile(target) as archive:
    for item in archive.infolist():
        if item.filename.endswith(('.p12', '.jks', 'credentials.json', 'password.txt')):
            result['issues'].append('Signing material found in app archive: ' + item.filename)
        if item.filename.endswith('.bundle'):
            bundle = archive.read(item)
            if re.search(rb'sb_secret_[A-Za-z0-9_-]{20,}', bundle):
                result['issues'].append('A Supabase administrative key appears in the JavaScript bundle')
            roles = set()
            for match in re.finditer(rb'eyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+', bundle):
                try:
                    payload = match.group(1)
                    role = json.loads(base64.urlsafe_b64decode(payload + b'=' * (-len(payload) % 4))).get('role')
                    if role:
                        roles.add(role)
                    if role == 'service_role':
                        result['issues'].append('A service-role JWT appears in the JavaScript bundle')
                except (ValueError, UnicodeDecodeError):
                    pass
            result['embedded_jwt_roles'] = sorted(roles)
        if not item.filename.endswith('.so'):
            continue
        data = archive.read(item)
        if data[:4] != b'\x7fELF':
            continue
        bits, endian = data[4], '<' if data[5] == 1 else '>'
        if bits == 2:
            offset = struct.unpack_from(endian + 'Q', data, 32)[0]
            entry_size, count = struct.unpack_from(endian + 'HH', data, 54)
        else:
            offset = struct.unpack_from(endian + 'I', data, 28)[0]
            entry_size, count = struct.unpack_from(endian + 'HH', data, 42)
        alignments = []
        for index in range(count):
            cursor = offset + index * entry_size
            if struct.unpack_from(endian + 'I', data, cursor)[0] == 1:
                alignments.append(struct.unpack_from(endian + ('Q' if bits == 2 else 'I'), data, cursor + (48 if bits == 2 else 28))[0])
        good = all(alignment >= 16384 for alignment in alignments)
        result['native_libraries'].append({'file': item.filename, 'load_alignments': alignments, 'supports_16kb_alignment': good})
        # Google's requirement concerns 64-bit ABIs. Record all ABIs for review.
        if ('arm64-v8a' in item.filename or 'x86_64' in item.filename) and not good:
            result['issues'].append(f'{item.filename} has a load segment below 16 KB')
def run_tool(arguments):
    return subprocess.run([str(argument) for argument in arguments], capture_output=True, check=True).stdout


try:
    # Always inspect the supplied artifact, never a generated build directory.
    if target.suffix == '.aab':
        java = Path('C:/Program Files/Android/Android Studio/jbr/bin/java.exe')
        bundletool = root / '.local/bundletool-all-1.18.3.jar'
        validation = run_tool([java, '-jar', bundletool, 'validate', '--bundle=' + str(target)])
        (root / 'artifacts' / (target.stem + '-bundletool-validation.txt')).write_bytes(validation)
        xml = ET.fromstring(run_tool([java, '-jar', bundletool, 'dump', 'manifest', '--bundle=' + str(target), '--module=base']))
        ns = '{http://schemas.android.com/apk/res/android}'
        application = xml.find('application')
        sdk = xml.find('uses-sdk')
        manifest = {'source': 'bundletool: archive base manifest', 'package': xml.get('package'),
            'version_code': xml.get(ns + 'versionCode'), 'version_name': xml.get(ns + 'versionName'),
            'permissions': [node.get(ns + 'name') for node in xml if node.tag.startswith('uses-permission')],
            'allow_backup': application.get(ns + 'allowBackup'),
            'target_sdk': sdk.get(ns + 'targetSdkVersion') if sdk is not None else None,
            'debuggable': application.get(ns + 'debuggable', 'false'),
            'schemes': sorted({node.get(ns + 'scheme') for node in xml.iter('data') if node.get(ns + 'scheme')})}
        result['bundletool_validation'] = 'passed'
    elif target.suffix == '.apk':
        aapt = Path.home() / 'AppData/Local/Android/Sdk/build-tools/36.0.0/aapt2.exe'
        badging = run_tool([aapt, 'dump', 'badging', target]).decode('utf-8')
        tree = run_tool([aapt, 'dump', 'xmltree', '--file', 'AndroidManifest.xml', target]).decode('utf-8')
        package = re.search(r"^package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'", badging, re.M)
        def bool_attribute(name, default):
            match = re.search(r'android:' + name + r'\([^)]*\)=(true|false)', tree)
            return match.group(1) if match else default
        manifest = {'source': 'aapt2: archive binary manifest', 'package': package.group(1),
            'version_code': package.group(2), 'version_name': package.group(3),
            'permissions': sorted(set(re.findall(r"^uses-permission(?:-sdk-\d+)?: name='([^']+)'", badging, re.M))),
            'allow_backup': bool_attribute('allowBackup', 'true'),
            'target_sdk': re.search(r"^targetSdkVersion:'([^']+)'", badging, re.M).group(1),
            'debuggable': bool_attribute('debuggable', 'false'),
            'schemes': sorted(set(re.findall(r'android:scheme\([^)]*\)="([^"]+)"', tree)))}
    else:
        raise ValueError('Expected an APK or AAB')
    result['manifest'] = manifest
    for permission in json.loads((root / 'app.json').read_text('utf-8'))['expo']['android']['blockedPermissions']:
        if permission in manifest['permissions']:
            result['issues'].append('Unexpected release permission: ' + permission)
    if manifest['allow_backup'] != 'false':
        result['issues'].append('Device backup should be disabled for local ride data')
    if manifest['debuggable'] != 'false':
        result['issues'].append('Release application is debuggable')
    if int(manifest['target_sdk']) < 36:
        result['issues'].append('Target SDK is below the documented Play requirement')
    preview = manifest['package'].endswith('.preview')
    expected_package = 'com.taqih.scooterapp.preview' if preview else 'com.taqih.scooterapp'
    expected_scheme = 'matrix2-preview' if preview else 'your-new-scheme'
    if manifest['package'] != expected_package or expected_scheme not in manifest['schemes']:
        result['issues'].append('Unexpected package or missing authentication scheme')
except (OSError, subprocess.CalledProcessError, ValueError, AttributeError, ET.ParseError) as error:
    # Do not print tool stdout/stderr: manifests can contain public API keys.
    result['issues'].append('Artifact manifest inspection failed: ' + type(error).__name__)
output = root / 'artifacts' / (target.stem + '-inspection.json')
output.write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps({'file': target.name, 'native_library_count': len(result['native_libraries']), 'issues': result['issues'], 'report': str(output.relative_to(root))}, indent=2))
sys.exit(1 if result['issues'] else 0)
