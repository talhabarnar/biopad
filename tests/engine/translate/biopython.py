from Bio import SeqIO
from Bio.SeqUtils import gc_fraction
records = list(SeqIO.parse("seqs.fasta", "fasta"))
records = [r for r in records if len(r.seq) > 300]
gcs = [gc_fraction(r.seq) for r in records]
SeqIO.write(records, "long.fasta", "fasta")
