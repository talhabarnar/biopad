#include <iostream>
#include <cmath>
double f(double x) { return std::pow(x, 2) + 3 * x; }
int main() {
    double total = 0;
    for (int i = 1; i <= 10; ++i) {
        total += i;
    }
    std::cout << total << std::endl;
    std::cout << "hello" << std::endl;
    return 0;
}
