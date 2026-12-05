#include "current_regulator.h"
#include <cassert>
int main(){
assert(startupSlew(0,5,.001f,true)<=.00601f);
assert(startupSlew(0,5,.1f,true)<=.01201f);
assert(startupSlew(2.88f,0,.001f,true)==0);
assert(startupSlew(2.88f,1,.001f,true)==1);
assert(startupSlew(2.88f,3,.001f,false)==3);
assert(startupSlew(2.88f,NAN,.001f,true)==0);
assert(currentDuty(3,5,.001f,90,2.88f)<2.88f);
}
