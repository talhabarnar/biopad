library(dplyr)
df <- read.csv("samples.csv")
df <- df %>%
  filter(reads > 1000000, tissue == "liver") %>%
  mutate(ratio = gc / 100) %>%
  arrange(desc(reads))
df <- na.omit(df)
df$per_million <- df$reads / 1000000
df %>% group_by(tissue) %>% summarise(m = mean(gc))
print(aggregate(reads ~ tissue, data = df, FUN = sum))
