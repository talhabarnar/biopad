import pandas as pd
from scipy import stats
import statsmodels.formula.api as smf
import seaborn as sns
import matplotlib.pyplot as plt
df = pd.read_csv("big.csv")
print(df.describe())
df = df[df["reads"] > 500000]
print(stats.ttest_ind(df[df["group"] == "treated"]["a"], df[df["group"] == "control"]["a"]))
model = smf.ols("a ~ b + c", data=df).fit()
print(model.summary())
print(stats.spearmanr(df["a"], df["b"]))
print(pd.crosstab(df["tissue"], df["batch"]))
print(stats.kruskal(*[g["a"] for _, g in df.groupby("tissue")]))
print(stats.shapiro(df["gc"]))
sns.boxplot(data=df, x="group", y="a")
plt.savefig("box.png")
df.to_csv("filtered.csv", index=False)
