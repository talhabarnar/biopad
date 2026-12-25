library(Biostrings)
seqs <- readDNAStringSet("seqs.fasta")
seqs <- seqs[width(seqs) > 300]
gc <- letterFrequency(seqs, "GC", as.prob = TRUE)
seqs <- reverseComplement(seqs)
writeXStringSet(seqs, "rc.fasta")
