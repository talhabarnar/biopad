#include <iostream>
#include <vector>
#include <numeric>
#include <algorithm>
using namespace std;
int main() {
    vector<double> x = {4, 8, 15, 16, 23, 42};
    cout << accumulate(x.begin(), x.end(), 0.0) << endl;
    double m = accumulate(x.begin(), x.end(), 0.0) / x.size();
    cout << *max_element(x.begin(), x.end()) << endl;
    sort(x.begin(), x.end(), greater<double>());
    printf("done\n");
    return 0;
}
