import pandas as pd
import math

# load the samples
df = pd.read_csv("samples.csv")
df = df[df["reads"] > 1000000]
df = df.sort_values("gc", ascending=False)
print(df.head(3))
print(df["gc"].mean())
total = 0
for i in range(1, 11):
    total += i ** 2
print(total)
x = 5
if x > 3:
    print("big")
else:
    print("small")
def area(r):
    return math.pi * r ** 2
print(area(2))
df.to_csv("filtered.csv", index=False)
