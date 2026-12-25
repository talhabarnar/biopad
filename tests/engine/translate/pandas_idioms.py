import pandas as pd
df = pd.read_csv("samples.csv")
df = df.dropna()
df = df.drop_duplicates(subset=["sample"])
df = df.rename(columns={"gc": "gc_content"})
df["per_million"] = df["reads"] / 1000000
df = df[["sample", "tissue", "reads", "per_million"]]
print(df.groupby("tissue")["reads"].sum())
print(df.nlargest(5, "reads"))
