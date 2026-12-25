library(stats)
df <- read.csv("samples.csv")
df <- df[df$reads > 1000000, ]
print(head(df, 3))
cat("mean gc:", mean(df$gc), "\n")
model <- lm(gc ~ reads, data = df)
print(summary(model))
total <- 0
for (i in 1:10) {
  total <- total + i
}
print(total)
sq <- function(x) x^2
write.csv(df, "out.csv", row.names = FALSE)
