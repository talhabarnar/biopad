# BioPad sentence dictionary

Every sentence BioPad turns into code. Write one per line in a `.steps` file (✎ English → Code). Numbers, names, columns, paths and formulas are yours to change; `…` marks where they go. In BioPad the same list is under **📖 Dictionary**, with search.

Languages: Py = Python, R, C++, PS = PowerShell. In a language a sentence isn't available in, the code gets a `TODO` comment that says which language can do it.

This file is generated from `src/nl/dict/` and the built-in phrases (`node tests/engine/dictionary.cjs <compiled engine>`); to add a sentence, add an entry there.

## Files & data

| Example | Other ways to say it | Languages |
|---|---|---|
| Open the downloads folder |  | Py · R · C++ · PS |
| Open the folder "C:\Users\me\data" |  | Py · R · C++ · PS |
| Take the file name from the command line |  | Py · R · C++ · PS |
| List all csv files |  | Py · R · C++ · PS |
| Find all fastq files in subfolders |  | Py · R · C++ |
| Read the csv file |  | Py · R · C++ · PS |
| Load a.csv |  | Py · R · C++ · PS |
| Use the example data |  | Py · R · C++ · PS |
| Load the iris data |  | Py · R |

## Tables

| Example | Other ways to say it | Languages |
|---|---|---|
| Show the first 5 rows |  | Py · R · C++ · PS |
| Show the column names |  | Py · R · C++ · PS |
| Summarize the data |  | Py · R · C++ · PS |
| Count the rows |  | Py · R · C++ · PS |
| Count rows by tissue |  | Py · R · C++ · PS |
| Keep rows where tissue is liver |  | Py · R · C++ · PS |
| Keep rows where reads > 1000000 |  | Py · R · C++ · PS |
| Remove rows where gc is empty |  | Py · R · C++ · PS |
| Sort by reads descending |  | Py · R · C++ · PS |
| Calculate the mean of gc |  | Py · R · C++ · PS |
| Show unique values of batch |  | Py · R · C++ · PS |

## Sequences (FASTA / FASTQ / VCF)

| Example | Other ways to say it | Languages |
|---|---|---|
| Read the fasta file |  | Py · R · C++ · PS |
| Read the fastq file |  | Py · R · C++ |
| Read the vcf file |  | Py · R · C++ |
| Calculate the GC content of each sequence |  | Py · R · C++ · PS |
| Keep sequences longer than 500 |  | Py · R · C++ · PS |
| Reverse complement each sequence |  | Py · R · C++ · PS |
| Translate each sequence |  | Py · R · C++ |

## Statistics

| Example | Other ways to say it | Languages |
|---|---|---|
| Spearman correlation between b and c |  | Py · R · C++ |
| Pearson correlation of height and weight |  | Py · R · C++ |
| Linear regression of a on b and c |  | Py · R · C++ |
| Fit a ~ b + c |  | Py · R · C++ · PS |
| Logistic regression of outcome on age and dose |  | Py · R · C++ |
| Quadratic regression of y on x |  | Py · R · C++ |
| T-test of reads by tissue |  | Py · R · C++ |
| Paired t-test between before and after |  | Py · R · C++ |
| Mann-Whitney test of reads by tissue |  | Py · R · C++ |
| ANOVA of yield by fertilizer |  | Py · R · C++ |
| Chi-square test of tissue and batch |  | Py · R · C++ |
| Test whether gc is normally distributed |  | Py · R · C++ |

## Plots & saving

| Example | Other ways to say it | Languages |
|---|---|---|
| Plot a histogram of gc |  | Py · R |
| Plot reads against gc |  | Py · R |
| Make a bar chart of counts by tissue |  | Py · R |
| Plot sin(x) from 0 to 10 |  | Py · R |
| Save the result to "filtered.csv" |  | Py · R · C++ · PS |

## Variables & arithmetic

| Example | Other ways to say it | Languages |
|---|---|---|
| Let x be 5 |  | Py · R · C++ · PS |
| Set total to 0 |  | Py · R · C++ · PS |
| y = 3x^2 + 2x - 1 |  | Py · R · C++ · PS |
| Calculate 2 plus 3 times 4 |  | Py · R · C++ · PS |
| What is the square root of 144 |  | Py · R · C++ · PS |
| Add 5 to x |  | Py · R · C++ · PS |
| Multiply total by 2 |  | Py · R · C++ · PS |
| Let v be the numbers from 1 to 10 |  | Py · R · C++ · PS |

## Loops & conditions

| Example | Other ways to say it | Languages |
|---|---|---|
| For i from 1 to 10, add i to total |  | Py · R · C++ · PS |
| Repeat 3 times: print "hello" |  | Py · R · C++ · PS |
| While x < 100, double x |  | Py · R · C++ · PS |
| If x > 10, print "big" otherwise print "small" |  | Py · R · C++ · PS |
| Sum of i^2 for i from 1 to 100 |  | Py · R · C++ · PS |

## Calculus & algebra

| Example | Other ways to say it | Languages |
|---|---|---|
| Define f(x) = x^2 + 3x |  | Py · R · C++ · PS |
| Take the derivative of x^3 + 2x |  | Py · R · C++ · PS |
| Second derivative of sin(x) * x |  | Py · R · C++ · PS |
| Derivative of f at x = 2 |  | Py · R · C++ · PS |
| Integrate x^2 from 0 to 3 |  | Py · R · C++ · PS |
| Integral of cos(x) |  | Py · R |
| Solve x^2 - 5x + 6 = 0 |  | Py · R · C++ · PS |
| Limit of sin(x)/x as x approaches 0 |  | Py · R · C++ · PS |
| Simplify (x^2 - 1)/(x - 1) |  | Py · R |
| Expand (x + 1)^3 |  | Py · R |

## Matrices

| Example | Other ways to say it | Languages |
|---|---|---|
| Let A be [[1, 2], [3, 4]] |  | Py · R · C++ · PS |
| Inverse of A |  | Py · R · C++ |
| Determinant of A |  | Py · R · C++ |
| Eigenvalues of A |  | Py · R · C++ · PS |
| Multiply A by B |  | Py · R · C++ |

## Numbers & random

| Example | Other ways to say it | Languages |
|---|---|---|
| Primes up to 100 |  | Py · R · C++ · PS |
| First 15 fibonacci numbers |  | Py · R · C++ · PS |
| Is 97 prime |  | Py · R · C++ · PS |
| Generate 100 random numbers from a normal distribution with mean 5 and sd 2 called noise |  | Py · R · C++ · PS |
| Set the seed to 42 |  | Py · R · C++ · PS |

## Program

| Example | Other ways to say it | Languages |
|---|---|---|
| Ask the user for a minimum length |  | Py · R · C++ · PS |
| Print "done" |  | Py · R · C++ · PS |

## Language

| Example | Other ways to say it | Languages |
|---|---|---|
| Do it in R |  | Py · R · C++ · PS |
| Do it in C++ |  | Py · R · C++ · PS |
| Do it in Python |  | Py · R · C++ · PS |

## Files & folders

| Example | Other ways to say it | Languages |
|---|---|---|
| copy "results.csv" to "D:\backup" | `copy … (to\|into) …` | Py · R · C++ · PS |
| move "old_runs" to "D:\archive" | `move … (to\|into) …` | Py · R · C++ · PS |
| rename the file "run1.fastq" to "sample1.fastq" | `rename (the )?(file\|folder) … to …` | Py · R · C++ · PS |
| delete the file "temp.txt" | `delete (the )?(file\|folder)? …`<br>`remove (the )?(file\|folder) …` | Py · R · C++ · PS |
| create a folder "results\plots" | `(create\|make) (a \|the )?(new )?(folder\|directory) …`<br>`new folder …` | Py · R · C++ · PS |
| zip "results" into "results.zip" | `(zip\|compress) … (into\|to\|as) …` | Py · R · C++ · PS |
| unzip "data.zip" into "data" | `(unzip\|extract) … (into\|to) …`<br>`(unzip\|extract) …` | Py · R · C++ · PS |
| decompress "reads.fastq.gz" | `(decompress\|gunzip\|ungzip) …` | Py · R · C++ · PS |
| gzip "reads.fastq" | `(gzip\|compress) (the file )?… (with\|using) gzip`<br>`gzip …` | Py · C++ · PS |
| size of "D:\data" | `(size\|disk usage) of …`<br>`how (big\|large) is …` | Py · R · C++ · PS |
| find files named "*.bam" in "D:\runs" | `find (all )?files (named\|called\|matching) … in …`<br>`find (all )?files (named\|called\|matching) …`<br>`search for files (named\|matching) … in …` | Py · R · C++ · PS |
| find files larger than 500 MB in "D:\" | `(find\|list\|show) files (larger\|bigger) than … ?(gb\|mb\|kb) in …`<br>`(find\|list\|show) files (larger\|bigger) than … ?(gb\|mb\|kb)` | Py · PS |
| find files changed in the last 7 days in "Documents" | `(find\|list\|show) files (changed\|modified\|edited) in the last … days?( in …)?` | Py · C++ · PS |
| count the files in "D:\runs" | `count (the )?files in …`<br>`how many files (are )?in …` | Py · R · C++ · PS |
| list the folders in "D:\projects" | `list (the )?(folders\|directories\|subfolders) in …` | Py · R · C++ · PS |
| search for "BRCA1" in all *.txt files | `search for … in (all )?(the )?… files( in …)?`<br>`find … in (all )?(the )?… files( in …)?` | Py · C++ · PS |
| replace "chr" with "" in "calls.bed" | `replace … with … in …` | Py · R · C++ · PS |
| add the prefix "run1_" to all *.fastq files | `(add\|put) (the )?prefix … to (all )?(the )?… files( in …)?`<br>`rename all … files (with\|adding) (the )?prefix …` | Py · C++ · PS |
| change the extension of all *.txt files to ".tsv" | `change the extension of (all )?… files to …( in …)?` | Py · C++ · PS |
| sha256 checksum of "reads.fastq.gz" | `(md5\|sha256\|sha1\|sha512) (hash\|checksum\|sum) of …`<br>`(hash\|checksum) of …` | Py · PS |
| compare "a.bam" and "b.bam" | `(are\|is) … and … (the same\|identical)`<br>`compare (the files )?… (and\|with) …` | Py · R · C++ · PS |
| how many lines in "reads.fastq" | `(how many lines (are )?in\|line count of\|count (the )?lines (in\|of)) …` | Py · R · C++ · PS |
| first 8 lines of "reads.fastq" | `(show the )?first … lines (of\|in) …`<br>`head of …` | Py · R · C++ · PS |
| last 5 lines of "run.log" | `(show the )?last … lines (of\|in) …`<br>`tail of …` | Py · R · C++ · PS |
| watch "run.log" | `(follow\|watch) (the file )?…` | Py · C++ · PS |
| back up "Documents\thesis" to "E:\backups" | `back ?up … to …( with (the )?date)?` | Py · C++ · PS |
| open "report.pdf" with the default app | `open (the )?(file\|folder)? … (in\|with) (the default app\|explorer\|its app)`<br>`show … in explorer` | Py · C++ · PS |
| show the current folder | `(show\|print\|what is) the current (folder\|directory)`<br>`where am i` | Py · R · C++ · PS |
| change folder to "D:\runs" | `(change\|switch) (the current )?(folder\|directory) to …`<br>`cd (to )?…` | Py · R · C++ · PS |
| download "https://example.org/data.csv" to "data.csv" | `download … (to\|as\|into) …`<br>`download …` | Py · R · PS |

## Running programs

| Example | Other ways to say it | Languages |
|---|---|---|
| run "analysis.py" with python | `run (the script )?… (with\|in\|using) python` | Py · C++ · PS |
| run "analysis.R" with Rscript | `run (the script )?… (with\|in\|using) (r\|rscript)` | Py · R · C++ · PS |
| run "fastqc --version" | `run (the command )?…`<br>`execute …` | Py · R · C++ · PS |
| run "samtools flagstat a.bam" and save the output to "flagstat.txt" | `run … and save (the )?(output\|result) (to\|in\|as) …` | Py · C++ · PS |
| time how long "python align.py" takes | `(time\|measure) how long … takes`<br>`how long does … take` | Py · R · C++ · PS |
| run "gzip -k {}" on every *.fastq file with 8 jobs at once | `run … on (each\|every) … file( in …)?( with … (jobs\|workers\|threads) at once\| in parallel with … (jobs\|workers\|threads))?` | Py · PS |
| install the python package biopython | `install (the )?python (package\|library\|module) …`<br>`pip install …` | Py · R · C++ · PS |
| install the R package ggplot2 | `install (the )?r (package\|library) …` | Py · R · C++ · PS |
| install Git.Git with winget | `install … (with\|using) winget`<br>`winget install …` | Py · C++ · PS |
| wait 5 seconds | `wait (for )?… (seconds\|second\|secs\|s)`<br>`sleep (for )?… (seconds\|second\|s)`<br>`pause (for )?… seconds` | Py · R · C++ · PS |
| is samtools installed | `where is … installed`<br>`(find\|locate) the program …`<br>`is … installed` | Py · R · C++ · PS |

## System & network

| Example | Other ways to say it | Languages |
|---|---|---|
| show the running processes by memory | `(list\|show) (the )?(running )?(processes\|programs)( by (memory\|cpu))?`<br>`what is (using\|eating) (the most )?(memory\|cpu\|ram)` | Py · PS |
| stop the process notepad | `(stop\|kill\|end\|close) (the )?(process\|program) …` | Py · C++ · PS |
| is chrome running | `is … running` | Py · C++ · PS |
| show the free disk space | `(show\|how much) (the )?(free )?disk space( is left)?`<br>`(show\|list) (the )?drives` | Py · C++ · PS |
| show the memory usage | `(show\|how much) (the )?(memory\|ram)( usage\| is used\| is free)?` | Py · C++ · PS |
| show the CPU usage | `(show\|what is) (the )?cpu (usage\|load)`<br>`how busy is the cpu` | Py · C++ · PS |
| show the system information | `(show\|what are) (the )?(system\|computer\|pc) (info\|information\|specs\|specifications)`<br>`(what\|which) (windows\|os\|operating system) version` | Py · R · C++ · PS |
| show the GPU | `(show\|what is\|which) (the )?(gpu\|graphics card\|video card)( info)?` | Py · C++ · PS |
| show the GPU temperature | `(show\|what is) (the )?(cpu \|gpu )?temperature` | Py · C++ · PS |
| show the uptime | `(show\|what is) (the )?uptime`<br>`when did (the )?(pc\|computer) (start\|boot)` | Py · C++ · PS |
| who am I | `who am i`<br>`(show\|what is) (the\|my) user ?name` | Py · R · C++ · PS |
| list the running services | `(list\|show) (the )?(running )?services` | C++ · PS |
| restart the service Spooler | `(start\|stop\|restart) (the )?service …` | PS |
| list the installed programs | `(list\|show) (the )?installed (programs\|apps\|software)` | C++ · PS |
| show the environment variable PATH | `(show\|get\|what is) (the )?environment variable …`<br>`(show\|print) $…` | Py · R · C++ · PS |
| set the environment variable OMP_NUM_THREADS to 30 | `set (the )?environment variable … to …` | Py · R · C++ · PS |
| show the PATH | `(show\|list) (the )?path`<br>`what is on (the\|my) path` | Py · R · C++ · PS |
| add "C:\tools\bin" to the PATH | `add … to (the\|my) path` | C++ · PS |
| show my IP address | `(show\|what is) (the\|my) ip( address)?`<br>`(show\|list) (the )?network adapters` | Py · C++ · PS |
| ping github.com | `ping …( … times)?` | Py · C++ · PS |
| is port 443 open on github.com | `is port … open on …`<br>`(check\|test) port … on …` | Py · C++ · PS |
| is "https://github.com" up | `is … (up\|online\|reachable)`<br>`check if … is (up\|online\|reachable)` | Py · C++ · PS |
| show the open connections | `(list\|show) (the )?(open\|network) connections`<br>`what is (listening\|connected)` | Py · C++ · PS |

## Sequences

| Example | Other ways to say it | Languages |
|---|---|---|
| N50 of the sequences | `n50( of the sequences)?`<br>`assembly statistics`<br>`(sequence\|contig) (length )?statistics` | Py · R · C++ · PS |
| Base composition of the sequences | `base composition( of the sequences)?`<br>`(nucleotide\|base) counts( of the sequences)?`<br>`count the bases` | Py · R · C++ · PS |
| Count k-mers of length 4 | `count (the )?k-?mers of (length\|size) …`<br>`count …-?mers`<br>`(most common\|top) …-?mers` | Py · R · C++ · PS |
| Find the motif "GAATTC" | `(find\|search for\|locate) (the )?motif …( in each sequence)?`<br>`where (does\|is) (the motif )?… (appear\|occur)` | Py · R · C++ · PS |
| Longest ORF of each sequence | `(find the )?longest (orf\|open reading frame) (of\|in) each sequence`<br>`find (the )?(orfs\|open reading frames)` | Py · R · C++ · PS |
| Translate each sequence in all six frames | `translate (each sequence )?in (all )?(6\|six) (reading )?frames` | Py · R · C++ · PS |
| Find duplicate sequences | `(find\|show) duplicate sequences`<br>`which sequences are identical` | Py · R · C++ · PS |
| Remove duplicate sequences | `(remove\|drop) duplicate sequences`<br>`keep (only )?unique sequences` | Py · R · C++ · PS |
| Remove sequences with ambiguous bases | `(remove\|drop) sequences with (any )?(ns\|n bases\|ambiguous bases)` | Py · R · C++ · PS |
| Trim the reads to 50 bases | `trim (each read\|the reads\|reads\|the sequences\|each sequence\|sequences) to … (bases\|bp\|nt)`<br>`keep (only )?the first … bases( of each (read\|sequence))?` | Py · R · C++ · PS |
| Mean quality of each read | `(mean\|average) quality (of\|for) (each\|every) read`<br>`read qualities` | Py · R · C++ · PS |
| Remove reads with a mean quality below 20 | `(remove\|drop\|discard) reads with (a )?mean quality (below\|under\|less than) …`<br>`keep reads with (a )?mean quality (of )?(at least\|above) …` | Py · R · C++ · PS |
| Split the sequences into files of 100 sequences | `split (the )?(sequences\|fasta\|records) into files of …( sequences)?( each)?` | Py · R · C++ · PS |
| Add the prefix "sampleA_" to each sequence name | `add the prefix … to (each\|all\|every) (sequence )?(name\|names\|id\|ids)`<br>`prefix (the )?(sequence )?(names\|ids) with …` | Py · R · C++ · PS |
| Codon usage of the sequences | `codon usage( of (the\|each\|all) sequences)?` | Py · R · C++ · PS |
| Quality per position | `(mean )?quality (per\|by\|at each) (position\|base\|cycle)`<br>`per(-\| )base quality( plot)?` | Py · R · C++ · PS |
| Sequence length distribution | `(read\|sequence) length (distribution\|histogram)`<br>`(histogram\|distribution) of (the )?(read\|sequence) lengths` | Py · R · C++ · PS |
| GC content distribution | `gc (content )?(distribution\|histogram)`<br>`(histogram\|distribution) of (the )?gc( content)?` | Py · R · C++ · PS |
| Build a tree of the sequences | `(build \|draw \|make )?(a )?(tree\|phylogeny\|dendrogram) of the sequences`<br>`cluster the sequences( by k-?mers)?`<br>`k-?mer distances between (the )?sequences` | Py · R |
| Digest the sequences with EcoRI and BamHI | `(digest\|cut) (the \|each )?sequences? with …`<br>`restriction (digest\|map\|sites) (of the sequences )?(with\|for) …` | Py · R · C++ · PS |
| Protein statistics of each sequence | `(protein (statistics\|properties\|parameters)\|molecular weight and (isoelectric point\|pi)) (of\|for) (each\|every\|the) (protein\|sequence)s?`<br>`isoelectric points? (of\|for) (each\|every\|the) (protein\|sequence)s?` | Py · R · C++ · PS |
| Amino acid composition of the proteins | `amino acid (composition\|counts\|frequencies)( of (the\|each) (proteins?\|sequences?))?` | Py · R · C++ · PS |
| Position frequency matrix of the sequences | `(position frequency matrix\|pfm\|position weight matrix\|pwm\|consensus( sequence)?\|sequence logo\|motif profile) (of\|for) the sequences` | Py · R · C++ |

## A single sequence

| Example | Other ways to say it | Languages |
|---|---|---|
| Reverse complement of ATGCGTTA | `reverse complement of …` | Py · R · C++ · PS |
| GC content of ATGCGTTA | `gc content of …` | Py · R · C++ · PS |
| Translate ATGGCCATTGTAATGGGCCGCTGA | `translate …`<br>`protein (from\|of\|encoded by) …` | Py · R · C++ · PS |
| Melting temperature of AGCTTAGCTAGGCTAGCA | `(melting temperature\|tm) of …` | Py · R · C++ · PS |
| Molecular weight of ATGCGTTA | `molecular weight of [the] [dna] [sequence] …` | Py · R · C++ · PS |
| Align GATTACA and GCATGCA | `(global )?align(ment of)? … (and\|with\|to) …`<br>`(needleman(-\| )wunsch\|global alignment) (of )?… (and\|with) …` | Py · R · C++ · PS |
| Local alignment of TTTACGTACGAAA and GGACGTACGCC | `local(ly)? align(ment of)? … (and\|with\|to) …`<br>`(smith(-\| )waterman\|local alignment) (of )?… (and\|with) …` | Py · R · C++ · PS |
| Hamming distance between GATTACA and GACTATA | `hamming distance (between\|of) … and …` | Py · R · C++ · PS |
| Edit distance between GATTACA and GCATGCA | `(edit\|levenshtein) distance (between\|of) … and …` | Py · R · C++ · PS |
| Transcribe ATGCGTTA | `transcribe …`<br>`(rna\|mrna) (of\|from) …` | Py · R · C++ · PS |
| Check the primer AGCTTAGCTAGGCTAGCAGT | `check (the )?primer …`<br>`primer (check\|stats\|statistics\|properties) (of\|for) …` | Py · R · C++ · PS |
| Complement of ATGCGTTA | `complement of …` | Py · R · C++ · PS |
| Longest ORF in ATGAAATGCCCTAAGGATGTTTTAG | `(find the )?(open reading frames\|orfs) in …`<br>`longest (orf\|open reading frame) (in\|of) …` | Py · R · C++ · PS |
| Count the bases in ATGCGTTAGG | `count (the )?(bases\|nucleotides\|letters) (in\|of) …`<br>`(base\|nucleotide) (counts\|composition) of …` | Py · R · C++ · PS |

## Genomic files (VCF, BED, GFF, SAM)

| Example | Other ways to say it | Languages |
|---|---|---|
| Count the variants per chromosome | `count (the )?(variants\|features\|intervals\|reads\|alignments\|rows) (per\|by\|on each\|for each) (chromosome\|contig\|seqid\|chrom\|reference)`<br>`(variants\|features\|intervals\|reads) per (chromosome\|contig\|reference)` | Py · R · C++ · PS |
| Count the features per strand | `count (the )?(features\|intervals\|genes\|rows) (per\|by\|on each) strand` | Py · R · C++ · PS |
| Transition/transversion ratio | `(ti/tv\|titv\|transition/transversion\|transition-transversion\|transition to transversion)( ratio)?` | Py · R · C++ · PS |
| Count the variant types | `(count )?(the )?variant types`<br>`count (the )?snps? and indels?`<br>`how many snps? and indels?` | Py · R · C++ · PS |
| Keep only the PASS variants | `keep (only )?(the )?(pass\|passing\|passed) variants`<br>`keep (only )?(the )?variants that pass(ed)?( the\| all)?( filters?)?`<br>`remove (the )?filtered variants` | Py · R · C++ · PS |
| Keep the variants with a quality of at least 30 | `keep (the )?variants with (a )?(qual\|quality)( score)? (of )?(at least\|above\|over\|greater than\|>=?) …`<br>`(remove\|drop) (the )?variants with (a )?(qual\|quality) (below\|under\|less than) …` | Py · R · C++ · PS |
| Extract DP from the INFO column | `extract … from (the )?info( column\| field)?`<br>`(get\|add) (the )?… (value\|field) from (the )?info( column\| field)?` | Py · R · C++ · PS |
| Count the genotypes per sample | `count (the )?genotypes( per sample)?`<br>`genotype counts( per sample)?`<br>`(het\|heterozygous) and (hom\|homozygous) (counts\|calls)( per sample)?` | Py · R · C++ · PS |
| Keep the variants on chr1 between 10000 and 50000 | `(keep )?(the )?(variants\|features\|intervals\|reads\|alignments\|rows) on … between … and …`<br>`(keep )?(the )?(variants\|features\|intervals\|reads\|alignments\|rows) in (the region )?…:…-…` | Py · R · C++ · PS |
| Total length of the intervals | `(total \|the )?length of (the \|all )?(intervals\|features\|regions\|genes)`<br>`(interval\|feature\|region) lengths`<br>`how many bases (do the\|are in the) (intervals\|regions\|features)( cover)?` | Py · R · C++ · PS |
| Merge the overlapping intervals | `merge (the )?overlapping (intervals\|features\|regions)`<br>`merge (the )?(intervals\|regions)` | Py · R · C++ · PS |
| Count the features by type | `count (the )?features (by\|per) type`<br>`(feature\|annotation) types`<br>`how many (genes\|exons\|features) of each type` | Py · R · C++ · PS |
| Keep only the gene features | `keep (only )?(the )?… features`<br>`keep (only )?(the )?features of type …` | Py · R · C++ · PS |
| Extract gene_id from the attributes | `extract … from (the )?attributes( column)?`<br>`(get\|add) (the )?… (attribute\|from the attributes)` | Py · R · C++ · PS |
| Save the features as a BED file "genes.bed" | `(save\|write\|export) (the )?(variants\|features\|intervals\|regions\|reads\|alignments\|rows) (as\|to) (a )?bed( file)? …` | Py · R · PS |
| Mapping statistics | `(mapping\|alignment) (statistics\|summary\|stats)`<br>`flag (summary\|statistics\|stats)`<br>`flagstat`<br>`how many reads (are\|were) mapped` | Py · R · C++ · PS |
| Keep only the mapped reads | `keep (only )?(the )?mapped reads`<br>`remove (the )?unmapped reads` | Py · R · C++ · PS |
| Keep only the primary alignments | `keep (only )?(the )?primary (alignments\|reads)`<br>`remove (the )?(secondary\|supplementary)( and (secondary\|supplementary))? alignments` | Py · R · C++ · PS |
| Keep the reads with a mapping quality of at least 30 | `keep (the )?(reads\|alignments) with (a )?mapping quality (of )?(at least\|above\|over\|>=?) …`<br>`(remove\|drop) (the )?(reads\|alignments) with (a )?mapping quality (below\|under\|less than) …` | Py · R · C++ · PS |
| Mapping quality distribution | `mapping quality (distribution\|histogram\|summary)`<br>`(distribution\|histogram\|summary) of (the )?mapping qualit(y\|ies)` | Py · R · C++ · PS |
| Insert size statistics | `insert size (statistics\|distribution\|summary)`<br>`(fragment\|insert) sizes?` | Py · R · C++ · PS |
| Coverage per chromosome | `(read )?(coverage\|depth)( per (chromosome\|reference))?`<br>`(coverage\|depth) (along\|across\|on) …`<br>`how (well\|deeply) (is\|are) (the )?(genome\|reference) covered` | Py · R · C++ · PS |
| Hardy-Weinberg test for each variant | `hardy(-\| )weinberg( equilibrium)?( test)?( for each variant\| of (the )?(variants\|genotypes))?`<br>`(allele\|alt allele) frequenc(y\|ies)( of each variant\| per variant)?` | Py · R · C++ · PS |
| Annotate the variants with the genes from "genes.gff3" | `annotate (the )?(variants\|intervals\|peaks\|reads\|rows) with (the )?(genes\|features) (from\|in) …`<br>`(which\|what) genes? (do\|are) (the )?(variants\|intervals\|peaks) (fall )?in(side)? (from\|using) …`<br>`overlap (the )?(variants\|intervals\|peaks) with …` | Py · R · C++ · PS |
| Nearest gene to each peak from "genes.gff3" | `(nearest\|closest) genes? (to\|for) (each\|every\|the) (peaks?\|intervals?\|variants?\|rows?) (from\|in\|using) …`<br>`distance (of\|from) (each\|every\|the) (peaks?\|intervals?\|variants?) to the (nearest\|closest) (gene\|tss) (from\|in\|using) …` | Py · R · C++ · PS |

## Omics & ecology tables

| Example | Other ways to say it | Languages |
|---|---|---|
| Convert the counts to CPM | `(convert\|normali(s\|z)e) (the )?counts to (cpm\|counts per million)`<br>`counts per million`<br>`cpm normali(s\|z)(e\|ation)` | Py · R · C++ · PS |
| Log2 transform the counts | `log2(-\| )transform (the )?(counts\|values\|data\|matrix\|table)`<br>`take (the )?log2 of (the )?(counts\|values\|data)` | Py · R · C++ · PS |
| Quantile normalize the values | `quantile(-\| )normali(s\|z)e (the )?(counts\|values\|data\|samples\|matrix\|table)`<br>`quantile normali(s\|z)ation` | Py · R · C++ · PS |
| Z-score each gene | `z-?score (each\|every\|the) (gene\|row\|feature\|taxon)s?`<br>`scale (each\|every\|the) (gene\|row\|feature)s?( to z-?scores)?`<br>`standardi(s\|z)e (each\|every\|the) (gene\|row\|feature)s?` | Py · R · C++ · PS |
| Keep the genes with at least 10 counts in 3 samples | `keep (the )?(genes\|rows\|features\|taxa\|peaks) with at least … (counts\|reads) in (at least )?… samples`<br>`(remove\|drop) (the )?low(-\| )count (genes\|rows\|features\|taxa)` | Py · R · C++ · PS |
| Keep the 50 most variable genes | `keep (the \|only the )?… most variable (genes\|rows\|features\|taxa)`<br>`top … most variable (genes\|rows\|features)` | Py · R · C++ · PS |
| Alpha diversity of each sample | `alpha diversity( of (each\|every\|the) samples?)?`<br>`shannon (diversity\|index)( of (each\|every\|the) samples?)?`<br>`(simpson\|species) (diversity\|richness)( of (each\|every\|the) samples?)?`<br>`diversity of (each\|every\|the) samples?` | Py · R · C++ · PS |
| Bray-Curtis distances between the samples | `bray(-\| )curtis( distances?\| dissimilarit(y\|ies))?( between (the )?samples)?`<br>`beta diversity( between (the )?samples)?` | Py · R · C++ · PS |
| Correlation between the samples | `correlation (between\|of\|among) (the )?samples`<br>`sample(-\| )(to(-\| )sample )?correlations?` | Py · R · C++ · PS |
| Cluster the samples | `cluster (the )?samples`<br>`(dendrogram\|hierarchical clustering) of (the )?samples`<br>`sample (dendrogram\|tree)` | Py · R |
| t-SNE plot of a, b and c colored by group | `t-?sne (plot )?of …( colou?red by …)?`<br>`t-?sne (plot )?of … by …` | Py · R |
| UMAP plot of a, b and c colored by group | `umap (plot )?of …( colou?red by …)?`<br>`umap (plot )?of … by …` | Py · R |
| Stacked bar chart of the relative abundance of the top 8 | `(stacked )?bar (chart\|plot) of (the )?relative abundances?( of the top …)?`<br>`relative abundance (bar )?(chart\|plot)( of the top …)?`<br>`composition (bar )?(chart\|plot)( of the top …)?` | Py · R |
| PCoA plot of the samples colored by condition from "design.csv" | `pcoa( plot)?( of the samples)?( colou?red by … from …)?`<br>`principal coordinates( analysis\| plot)?( of the samples)?( colou?red by … from …)?` | Py · R |
| PERMANOVA of the samples by condition from "design.csv" | `permanova (of the samples )?by … (from\|in) …( with … permutations)?`<br>`(adonis\|permutational anova) (of the samples )?by … (from\|in) …` | Py · R |
| Heatmap of the 30 most variable genes | `(clustered )?heatmap of the … most variable (genes\|rows\|features\|taxa)`<br>`heatmap of the top … (genes\|rows\|features)( by variance)?` | Py · R |

## Genes & multiple testing

| Example | Other ways to say it | Languages |
|---|---|---|
| Keep the significant genes with padj below 0.05 and log2fc above 1 | `keep (the )?significant (genes\|rows\|features) with … (below\|under\|less than\|<) … and (absolute )?… (above\|over\|greater than\|>) …`<br>`keep (the )?significant (genes\|rows\|features) with … (below\|under\|less than\|<) …` | Py · R |
| MA plot of log2fc and baseMean | `ma plot (of\|for\|with) … (and\|against\|over) …` | Py · R |
| Enrichment of gene in "sets.gmt" | `(gene set \|pathway )?enrichment (of\|for) (the genes in )?… (in\|against\|using) (the gene sets (in\|from) )?…`<br>`over(-\| )representation (analysis )?(of\|for) … (in\|against\|using) …` | Py · R |
| Limma of "counts.csv" with groups from "design.csv" column condition | `limma (differential expression )?(of\|for\|from) … with (the )?(groups\|conditions\|samples) (from\|in) … (column\|by\|using) …` | R |
| Adjust the p-values in pvalue with fdr | `(adjust\|correct) (the )?p(-\| )?values (in\|of) …( (with\|using) (bonferroni\|holm\|fdr\|bh\|benjamini(-\| )hochberg))?`<br>`multiple testing correction (of\|for) …` | Py · R · C++ · PS |
| Hypergeometric test with 12 genes in common, 150 in the set, 300 in my list and 20000 in total | `hypergeometric test with … (genes )?in common,? … (genes )?in the (set\|pathway),? … (genes )?in (my\|the) list,? (and\|out of) … (genes )?(in total\|total)`<br>`enrichment of … overlapping genes with a set of …, a list of … and … genes in total` | Py · R · C++ · PS |
| Differential expression of "counts.csv" with groups from "design.csv" column condition | `differential expression (of\|for\|from) … with (the )?(groups\|conditions\|samples) (from\|in) … (column\|by\|using) …` | Py · R |

## Comparing groups

| Example | Other ways to say it | Languages |
|---|---|---|
| Welch ANOVA of yield by fertilizer | `welch('s)? anova (of\|for) … by …`<br>`anova (of\|for) … by … (with\|assuming) unequal variances` | Py · R · C++ · PS |
| Repeated measures ANOVA of q1, q2 and q3 | `repeated(-\| )measures anova (of\|for\|across) …`<br>`within(-\| )subjects? anova (of\|for) …` | Py · R · PS |
| Dunn's test of a by tissue | `dunn('s)? (post hoc )?test (of\|for) … by …`<br>`post hoc (test )?(after\|for) (the )?kruskal(-\| )wallis (test )?(of\|for) … by …` | Py · R · C++ · PS |
| Wilcoxon signed-rank test between a and b | `wilcoxon signed(-\| )rank(s)? test (of\|between\|for) … and …`<br>`wilcoxon test (of\|between) … and … paired`<br>`paired wilcoxon test (of\|between) … and …` | Py · R · C++ · PS |
| Eta squared of yield by fertilizer | `eta(-\| )squared (of\|for) … by …`<br>`effect size (of\|for) … by …` | Py · R · C++ · PS |
| Independent samples t-test of a by group | `independent(-\| )samples t(-\| )?test (of\|for) … by …`<br>`full t(-\| )?test (of\|for) … by …` | Py · R · C++ · PS |
| Levene's test of a by group | `levene'?s test (of\|for) … by …`<br>`(test )?(equality\|homogeneity) of variances? (of\|for) … by …` | Py · R · C++ · PS |
| Cohen's d of a by group | `cohen'?s d (of\|for) … by …`<br>`effect size (of\|for) … by …` | Py · R · C++ · PS |
| One-way ANOVA of yield by fertilizer with post hoc tests | `one(-\| )way anova (of\|for) … by … with post(-\| )?hoc( tests)?`<br>`anova (of\|for) … by … with (tukey\|post(-\| )?hoc)( tests)?` | Py · R · C++ · PS |
| Tukey test of a by group | `(tukey\|post(-\| )?hoc\|pairwise) (test\|tests\|comparisons) (of\|for) … by …`<br>`tukey hsd (of\|for) … by …` | Py · R · C++ · PS |
| Two-way ANOVA of yield by fertilizer and water | `two(-\| )way anova (of\|for) … by … and …`<br>`factorial anova (of\|for) … by … and …` | Py · R · C++ · PS |
| ANCOVA of a by group controlling for b | `ancova (of\|for) … by … (controlling for\|adjusting for\|with (the )?covariate) …`<br>`analysis of covariance (of\|for) … by … (controlling for\|with covariate) …` | Py · R · C++ · PS |
| Kruskal-Wallis test of a by group | `kruskal(-\| )wallis (test )?(of\|for) … by …` | Py · R · C++ · PS |
| Friedman test of a, b and c | `friedman (test )?(of\|on\|for) …` | Py · R · C++ · PS |
| McNemar test of before and after | `mcnemar'?s? test (of\|for) … and …` | Py · R · C++ · PS |
| Fisher's exact test of treated and response | `fisher'?s? exact test (of\|for\|on) … (and\|by) …` | Py · R · C++ · PS |
| Chi-square goodness of fit test of tissue | `chi(-\| )?square goodness(-\| )of(-\| )fit (test )?(of\|for) …`<br>`are the categories of … equally common` | Py · R · C++ · PS |
| Kolmogorov-Smirnov test of gc | `kolmogorov(-\| )smirnov (test )?(of\|for) …`<br>`ks test (of\|for) …` | Py · R · C++ · PS |
| Binomial test of 7 successes out of 20 against p = 0.5 | `binomial test (of\|for) … (successes )?(in\|out of) … (trials )?(against\|with) (p\|probability)( =)? …` | Py · R · C++ · PS |

## Agreement

| Example | Other ways to say it | Languages |
|---|---|---|
| Cohen's kappa between q1 and q2 | `cohen('s)? kappa (between\|of\|for) … and …`<br>`(inter(-\| )rater )?agreement (between\|of) … and …` | Py · R · C++ · PS |
| Bland-Altman plot of sepal_length and petal_length | `bland(-\| )altman( plot\| analysis)? (of\|for\|between) … and …`<br>`limits of agreement (of\|for\|between) … and …` | Py · R · C++ · PS |
| Intraclass correlation of q1, q2 and q3 | `(intraclass correlation\|icc) (of\|for\|between) …` | Py · R · C++ · PS |
| Fleiss' kappa of q1, q2 and q3 | `fleiss('s\|'\|s)? kappa (of\|for\|between) …` | Py · R · C++ · PS |

## 2x2 tables

| Example | Other ways to say it | Languages |
|---|---|---|
| Odds ratio of treated and response | `(odds ratio\|relative risk\|risk ratio\|risk difference)( and (odds ratio\|relative risk\|risk ratio))? (of\|for\|between) … (and\|on\|with) …`<br>`2(x\| by )2 table (of\|for) … (and\|by) …` | Py · R · C++ · PS |
| Sensitivity and specificity of before against after | `(sensitivity and specificity\|diagnostic accuracy\|diagnostic test (statistics\|performance)) of … (against\|for\|versus\|vs.?\|compared to) …` | Py · R · C++ · PS |

## Models

| Example | Other ways to say it | Languages |
|---|---|---|
| Odds ratios of response on age and dose | `odds ratios (of\|for) … (on\|by\|from) …`<br>`logistic regression odds ratios (of\|for) … (on\|by) …` | Py · R · PS |
| Diagnostic plots of a on b and c | `(regression )?diagnostic plots (of\|for) … on …`<br>`residual plots (of\|for) … on …`<br>`check the regression of … on …` | Py · R |
| Meta-analysis of logor with standard errors se labelled by study | `meta(-\| )analysis of … with (standard errors?\|se) …( (labelled\|labeled\|named) by …)?`<br>`(pool\|combine) … with (standard errors?\|se) …( (labelled\|labeled\|named) by …)?` | Py · R · C++ · PS |

## Describing

| Example | Other ways to say it | Languages |
|---|---|---|
| Find the outliers in a | `(find\|show\|list) (the )?outliers (in\|of) …`<br>`outliers (in\|of) …` | Py · R · C++ · PS |
| Test the normality of a by group | `(test\|check) (the )?normality of … (by\|in each\|for each\|within each) …`<br>`shapiro(-\| )wilk test of … by …` | Py · R · C++ · PS |
| Bootstrap confidence interval for the median of a | `bootstrap (95% )?confidence interval (for\|of) the … of …`<br>`bootstrap (the )?… of …` | Py · R · PS |
| Cramér's V of tissue and batch | `cram(e\|é)r('s)? v (of\|for\|between) … and …`<br>`(strength of )?association between … and …` | Py · R · C++ · PS |
| Trend test of yield over age | `(mann(-\| )kendall )?trend test (of\|for) … (over\|by\|against\|across) …`<br>`is there a trend in … (over\|by\|across) …`<br>`sen('s)? slope (of\|for) … (over\|by\|against) …` | Py · R · PS |

## Preparing data

| Example | Other ways to say it | Languages |
|---|---|---|
| Remove the outliers from a | `(remove\|drop\|exclude) (the )?outliers (from\|in\|of) …` | Py · R · C++ · PS |
| 5-point moving average of a | `…(-\| )(point\|row\|value\|day) moving average of …`<br>`moving average of … over … (points\|rows\|values\|days)`<br>`rolling mean of … over … (points\|rows\|values\|days)` | Py · R · C++ · PS |
| Cumulative sum of reads | `cumulative (sum\|total) of …`<br>`running (sum\|total) of …` | Py · R · C++ · PS |
| Rescale a to 0 to 1 | `(rescale\|normali(s\|z)e\|scale) … to (0\|zero)( to \|-\| and )(1\|one)`<br>`min(-\| )max (scale\|normali(s\|z)e) …` | Py · R · C++ · PS |
| Remove rows with missing values | `(remove\|drop\|delete\|exclude) (rows\|cases\|observations) with (any )?missing (values\|data)`<br>`listwise deletion`<br>`(remove\|drop) missing (values\|data)` | Py · R · C++ · PS |
| Remove rows with missing gc | `(remove\|drop\|delete\|exclude) (rows\|cases) with (a )?missing …`<br>`(remove\|drop\|delete\|exclude) (rows\|cases) where … is missing` | Py · R · C++ · PS |
| Compute ratio = reads / 1000000 | `compute … = …`<br>`(create\|make\|add) (a )?(new )?(column\|variable) … = …`<br>`(create\|make\|add) (a )?(new )?(column\|variable) (called\|named) … (as\|=) …` | Py · R · C++ · PS |
| Recode tissue into organ_system with liver = digestive, brain = nervous | `recode … (into\|as) … (with\|using) …`<br>`recode … (with\|using) …` | Py · R · C++ · PS |
| Split age into 4 groups | `(split\|cut\|bin\|categori(s\|z)e\|divide) … into … (equal )?(groups\|bins\|categories\|quantiles)` | Py · R · C++ · PS |
| Rank reads | `rank …`<br>`(add\|compute) ranks (of\|for) …` | Py · R · C++ · PS |
| Standardize reads | `standardi(s\|z)e (the column )?…`<br>`(add\|save) z(-\| )?scores (of\|for) …( as a (new )?column)?` | Py · R · C++ · PS |
| Keep only the columns sample, tissue and reads | `keep (only )?(the )?columns …`<br>`select (the )?(columns\|variables) …` | Py · R · C++ · PS |
| Drop the column batch | `(drop\|remove\|delete) (the )?columns? …` | Py · R · C++ · PS |
| Rename gc to gc_content | `rename (the column )?… (to\|as) …` | Py · R · C++ · PS |
| Merge with "clinical.csv" by sample | `merge (it )?with … (by\|on\|using) …`<br>`join (it )?with … (by\|on\|using) …` | Py · R · C++ · PS |
| Save the data to "cleaned.sav" as a sav file | `save (the result \|the data \|it )?(to\|as) … as a sav file`<br>`save (the result \|the data \|it )?(to\|as) ….sav` | Py · R |

## Survival

| Example | Other ways to say it | Languages |
|---|---|---|
| Survival at 12 for time with event status by group | `survival (probability )?at … (for\|of) … (with\|and) (event\|status) …( by …)?`<br>`(probability of )?surviving (past\|to\|beyond) … (for\|of) … (with\|and) (event\|status) …( by …)?` | Py · R |
| Kaplan-Meier of time with event status | `(kaplan(-\| )meier\|survival curve\|survival analysis) (of\|for) … (with\|and) (event\|status\|death\|censoring) …` | Py · R · C++ · PS |
| Kaplan-Meier of time with event status by group | `(kaplan(-\| )meier\|survival curves?\|survival analysis) (of\|for) … (with\|and) (event\|status\|death\|censoring) … by …`<br>`log(-\| )rank test (of\|for) … (with\|and) (event\|status) … by …` | Py · R · C++ · PS |
| Cox regression of time with event status on age and dose | `cox (regression\|model\|proportional hazards( model)?) (of\|for) … (with\|and) (event\|status) … on …` | Py · R · C++ · PS |

## Any R or Python function

| Example | Other ways to say it | Languages |
|---|---|---|
| Apply psych::describe to reads and gc | `(apply\|use\|run\|call) (the function )?… (to\|on\|with\|for) …`<br>`(apply\|use\|run\|call) (the function )?… (to\|on) the (whole )?(table\|data)` | Py · R |
| Apply scipy.stats.skew to each of reads and gc | `(apply\|use\|run\|call) (the function )?… (to\|on) each (of )?(the columns )?…`<br>`… of each (of )?(the columns )?…` | Py · R |

## Cleaning data

| Example | Other ways to say it | Languages |
|---|---|---|
| Count the missing values per column | `count (the )?missing values( (per\|in each\|for each\|by) column)?`<br>`how many (values are )?missing (values )?(per\|in each) column`<br>`missing values (per\|in each\|by) column` | Py · R · C++ · PS |
| Fill the missing values in a with the mean | `fill (the )?missing values (in\|of) … with (the \|its )?(mean\|average)`<br>`replace (the )?missing values (in\|of) … with (the \|its )?(mean\|average)`<br>`impute … with (the )?(mean\|average)` | Py · R · C++ · PS |
| Fill the missing values in a with the median | `fill (the )?missing values (in\|of) … with (the \|its )?median`<br>`replace (the )?missing values (in\|of) … with (the \|its )?median`<br>`impute … with (the )?median` | Py · R · C++ · PS |
| Fill the missing values in a with 0 | `fill (the )?missing values (in\|of) … with …`<br>`replace (the )?missing values (in\|of) … with …` | Py · R · C++ · PS |
| Fill the missing values in a forward | `fill (the )?missing values (in\|of) … (forward\|downward\|from the (row\|value) above)`<br>`carry … forward( into (the )?missing values)?` | Py · R · C++ · PS |
| Make tissue lowercase | `(make\|convert\|change) … (to )?lower(-\| )?case`<br>`lower(-\| )?case …` | Py · R · C++ · PS |
| Make tissue uppercase | `(make\|convert\|change) … (to )?upper(-\| )?case`<br>`upper(-\| )?case …` | Py · R · C++ · PS |
| Trim the spaces in tissue | `trim (the )?(spaces\|whitespace\|blanks) (in\|from\|of) …`<br>`strip (the )?(spaces\|whitespace) (in\|from) …` | Py · R · C++ · PS |
| Replace "lung" with "lungs" in the column tissue | `replace … with … in (the )?column …`<br>`in (the )?column …(,)? replace … with …` | Py · R · C++ · PS |
| Extract the numbers from sample | `extract (the )?numbers? (from\|in\|out of) …`<br>`(get\|pull) (the )?numbers? out of …` | Py · R · C++ · PS |
| Convert reads to a number | `(convert\|change\|make) … (to\|into) (a )?numbers?`<br>`make … numeric`<br>`convert … to numeric` | Py · R · C++ · PS |
| Convert visit_date to a date | `(convert\|change\|make) … (to\|into) (a )?dates?`<br>`read … as (a )?dates?`<br>`parse … as (a )?dates?` | Py · R · C++ · PS |
| Keep the rows where visit_date is after 2024-01-01 | `keep (the )?rows (where\|with) … (is )?(after\|before\|on or after\|on or before\|from\|until) …` | Py · R · C++ · PS |
| Add the year from visit_date | `(add\|extract\|get) (the )?(year\|month\|weekday\|day of the week) (from\|of) …` | Py · R · C++ · PS |
| Unique values of tissue | `(show \|list )?(the )?(unique\|distinct\|different) values (of\|in) …`<br>`how many (unique\|distinct\|different) values (are )?(in\|of) …` | Py · R · C++ · PS |
| Add row numbers | `add (a column of )?row numbers`<br>`number the rows`<br>`add an id column` | Py · R · C++ · PS |

## Lab data analysis

| Example | Other ways to say it | Languages |
|---|---|---|
| Delta delta Ct of target_ct normalized to gapdh_ct by group with control as the control | `(delta(-\| )delta ct\|ddct\|δδct\|2^-ddct\|relative expression) (of\|for) … (normali(s\|z)ed to\|against\|relative to\|with reference) … by … (with\|using) … as (the )?(control\|reference\|calibrator)( group)?` | Py · R · C++ · PS |
| PCR efficiency from ct and conc | `(pcr \|amplification )?efficiency (from\|of) … (and\|against\|vs.?\|by) …`<br>`standard curve (of\|for) … (on\|against\|by) …` | Py · R · C++ · PS |
| Dose-response curve of response by dose | `dose(-\| )response (curve\|fit) (of\|for) … (by\|on\|against\|vs.?) …`<br>`(ic50\|ec50\|4pl\|four(-\| )parameter logistic)( fit\| curve)? (of\|for) … (by\|on\|against\|vs.?) …` | Py · R · C++ · PS |
| Standard curve of absorbance on conc and predict the unknowns | `(fit a \|use a )?standard curve (of\|for) … (on\|against\|by) … and predict (the )?unknowns?`<br>`predict (the )?unknowns? from a standard curve of … (on\|against\|by) …` | Py · R · C++ · PS |
| Growth rate of od over time | `(growth rate\|doubling time) (of\|from) … (over\|by\|against) …`<br>`exponential growth (rate )?of … (over\|by) …` | Py · R · C++ · PS |
| Michaelis-Menten fit of rate by substrate | `(fit )?michaelis(-\| )menten (kinetics \|curve \|fit )?(of\|for) … (by\|on\|against\|vs.?) …`<br>`(vmax and km\|km and vmax) (of\|for\|from) … (by\|on\|against) …` | Py · R · C++ · PS |
| Normalize a to group control as percent | `(normali(s\|z)e\|express) … (to\|as (a )?percent(age)? of) (the )?(mean of )?… …( as (a )?percent(age)?)?` | Py · R · C++ · PS |

## Describing data

| Example | Other ways to say it | Languages |
|---|---|---|
| Coefficient of variation of reads | `(coefficient of variation\|cv) (of\|for) …` | Py · R · C++ · PS |
| Standard error of reads | `standard error (of the mean )?(of\|for) …`<br>`sem (of\|for) …` | Py · R · C++ · PS |
| Geometric mean of reads | `geometric mean (of\|for) …` | Py · R · C++ · PS |
| Harmonic mean of gc | `harmonic mean (of\|for) …` | Py · R · C++ · PS |
| Interquartile range of gc | `(interquartile range\|iqr) (of\|for) …` | Py · R · C++ · PS |
| Median absolute deviation of gc | `(median absolute deviation\|mad) (of\|for) …` | Py · R · C++ · PS |
| Skewness of gc | `skewness (of\|for) …` | Py · R · C++ · PS |
| Kurtosis of gc | `kurtosis (of\|for) …` | Py · R · C++ · PS |
| Range of reads | `range (of\|for) …` | Py · R · C++ · PS |
| Mode of tissue | `mode (of\|for) …`<br>`most common value (of\|in) …` | Py · R · C++ · PS |
| Frequencies of tissue | `frequenc(y\|ies) (table )?(of\|for) …`<br>`frequency table (of\|for) …`<br>`frequencies …` | Py · R · C++ · PS |
| Descriptive statistics of reads and gc | `descriptive statistics (of\|for) …`<br>`descriptives (of\|for) …`<br>`describe (the columns )?…` | Py · R · C++ · PS |
| Means of reads and gc by tissue | `(means\|averages) of … by …`<br>`compare (the )?means of … by …`<br>`(summari(s\|z)e\|describe\|explore) … by …`<br>`aggregate … by …` | Py · R · C++ · PS |
| Crosstab of tissue by batch | `cross(-\| )?tab(ulation\|ulate)? (of )?… (by\|and\|with) …`<br>`contingency table (of\|for) … (and\|by) …` | Py · R · C++ · PS |
| Q-Q plot of gc | `(q-?q\|quantile-quantile\|normal probability) plot (of\|for) …` | Py · R |
| Scatter matrix of a, b and c | `scatter(plot)? matrix (of\|for) …`<br>`pairs plot (of\|for) …` | Py · R |

## Correlation & regression

| Example | Other ways to say it | Languages |
|---|---|---|
| Correlation matrix of a, b and c | `(pearson )?correlation matrix (of\|for) …`<br>`correlations (between\|of\|among) …` | Py · R · C++ · PS |
| Spearman correlation matrix of a, b and c | `spearman correlation matrix (of\|for) …`<br>`rank correlations (between\|of\|among) …` | Py · R · C++ · PS |
| Partial correlation between a and b controlling for c | `partial correlation (of\|between) … and … (controlling for\|adjusting for\|removing) …` | Py · R · C++ · PS |
| Regression of a on b and c with standardized coefficients | `(linear )?regression of … on … with (standardi(s\|z)ed coefficients\|betas)`<br>`standardi(s\|z)ed regression of … on …` | Py · R · C++ · PS |
| VIF of a, b and c | `(vif\|variance inflation factors?\|collinearity (statistics\|diagnostics)) (of\|for) …` | Py · R · C++ · PS |
| Stepwise regression of a on b, c and group | `(stepwise\|backward) regression of … on …` | Py · R |
| Poisson regression of visits on age and dose | `poisson regression of … on …`<br>`(count\|log-linear) regression of … on …` | Py · R · C++ · PS |
| Multinomial regression of species on sepal_length and sepal_width | `multinomial (logistic )?regression of … on …` | Py · R |
| Ordinal regression of rating on age and dose | `ordinal (logistic )?regression of … on …`<br>`proportional odds (model\|regression) of … on …` | Py · R |
| Mixed model of a on b with random intercept for group | `(linear )?mixed (effects )?model of … on … with (a )?random (intercept\|effect) (for\|of\|by\|per) …`<br>`multilevel model of … on … (grouped by\|with groups) …` | Py · R |

## Scales & dimensions

| Example | Other ways to say it | Languages |
|---|---|---|
| Cronbach's alpha of q1, q2, q3 and q4 | `(cronbach('?s)? )?alpha (of\|for) …`<br>`reliability (analysis )?(of\|for) …`<br>`internal consistency (of\|for) …` | Py · R · C++ · PS |
| Principal component analysis of a, b and c | `(principal component analysis\|principal components\|pca) (of\|on\|for) …` | Py · R · C++ · PS |
| Factor analysis of q1, q2, q3, q4, q5 and q6 with 2 factors | `factor analysis (of\|on\|for) … with … factors?`<br>`extract … factors? from …` | Py · R |
| Cluster a, b and c into 3 groups | `k(-\| )?means (clustering )?(of\|on\|for) … with … clusters`<br>`cluster … into … (groups\|clusters)` | Py · R · C++ · PS |
| Hierarchical clustering of a, b and c into 3 clusters | `hierarchical clustering (of\|on\|for) … (into\|with) … (groups\|clusters)` | Py · R · C++ · PS |
| Discriminant analysis of species from sepal_length, sepal_width and petal_length | `(linear )?discriminant analysis (of\|for) … (from\|using\|with\|on) …` | Py · R · C++ |

## Planning studies

| Example | Other ways to say it | Languages |
|---|---|---|
| Sample size for a t-test with effect size 0.5 and power 0.8 | `sample size for a t(-\| )?test with effect size … and power …( at alpha …)?`<br>`how many (subjects\|samples\|people) (per group )?for (an )?effect size … (and\|with) power …` | Py · R |
| Power of a t-test with effect size 0.5 and 30 per group | `power of a t(-\| )?test with effect size … and … (per group\|in each group)( at alpha …)?` | Py · R |
| sample size to compare proportions 0.3 and 0.5 with power 0.8 | `sample size (for\|to) compar(e\|ing) (two )?proportions … and …( with\| and)? power …( at alpha …)?`<br>`how many (subjects \|people \|patients )?per group (for\|to detect) proportions … (vs.?\|and\|versus) …( with\| and)? power …( at alpha …)?` | Py · R · C++ · PS |
| sample size to detect a correlation of 0.3 with power 0.8 | `sample size (for\|to detect) a correlation of …( with\| and)? power …( at alpha …)?`<br>`how many (subjects \|people \|samples )?(for\|to detect) a correlation of …( with\| and)? power …( at alpha …)?` | Py · R · C++ · PS |

## Plots

| Example | Other ways to say it | Languages |
|---|---|---|
| Box plot of a by group with points | `box ?plot of … by … with (the )?points`<br>`box ?plots? of … (by\|per\|for each) … showing (the )?points` | Py · R |
| Violin plot of a by group | `violin plot of … by …` | Py · R |
| Bar chart of the mean a by group with error bars | `bar (chart\|plot\|graph) of (the )?mean … by …( with error bars)?`<br>`mean … by … as a bar (chart\|plot)` | Py · R |
| Line plot of a over b | `line (plot\|chart\|graph) of … (over\|against\|by) …`<br>`plot … over … as a line` | Py · R |
| Density plot of a by group | `density (plot\|curve) of … by …`<br>`density plots of … (for each\|per) …` | Py · R |
| Histogram of a by group | `histogram of … by …`<br>`histograms of … (for each\|per) …` | Py · R |
| Scatter plot of a against b colored by group | `scatter ?plot of … against … colou?red by …`<br>`plot … against … colou?red by …` | Py · R |
| Scatter plot of a against b with a regression line | `scatter ?plot of … against … with a (regression\|trend\|fitted) line`<br>`plot … against … with a (regression\|trend\|fitted) line` | Py · R |
| Heatmap of a, b and c | `(clustered )?heatmap of …`<br>`heat ?map of (the columns )?…` | Py · R |
| Correlation heatmap of a, b and c | `correlation heat ?map of …`<br>`heat ?map of the correlations (of\|between) …` | Py · R |
| PCA plot of a, b and c colored by group | `pca plot of … colou?red by …`<br>`plot the principal components of … colou?red by …` | Py · R |
| Volcano plot of log2fc and padj | `volcano plot (of\|with\|from) … and …`<br>`volcano plot with fold change … and p(-\| )?values? …` | Py · R |

## Machine learning

| Example | Other ways to say it | Languages |
|---|---|---|
| Random forest of species from sepal_length, sepal_width and petal_length | `random forest (model )?(of\|for\|predicting) … (on\|from\|using\|with) …` | Py · R |
| Lasso regression of a on b and c | `(lasso\|ridge\|elastic net) regression of … on …` | Py · R |
| ROC curve of a predicting response | `roc curve (of\|for) … (predicting\|for\|against) …`<br>`(auc\|area under the curve) of … (for\|predicting) …` | Py · R |
| Silhouette score of 3 clusters of a, b and c | `silhouette (score\|width) (of\|for) … clusters (of\|on\|for) …`<br>`how good are … clusters (of\|for) …` | Py · R |
| Forecast of a for the next 5 steps | `(arima\|forecast) (of\|for) … for (the next )?… (steps\|periods\|points\|values)`<br>`forecast the next … values of …` | Py · R |

## Reshaping tables

| Example | Other ways to say it | Languages |
|---|---|---|
| Convert to long format keeping sample | `(make\|convert\|reshape\|turn) (it \|the table )?(in)?to long format (keeping\|with) …`<br>`long format (keeping\|with) …`<br>`melt (the table )?(keeping\|by) …` | Py · R · C++ · PS |
| Convert to wide format with variable as columns and value as values | `(make\|convert\|reshape\|turn) (it \|the table )?(in)?to wide format with … as columns and … as values`<br>`pivot … by …` | Py · R · C++ · PS |
| Sum of reads by tissue | `(sum\|total\|totals) of … (by\|per\|for each) …` | Py · R · C++ · PS |
| Top 10 rows by reads | `top … rows by …`<br>`(the )?… (rows\|samples\|genes) with the (highest\|largest\|biggest) …` | Py · R · C++ · PS |
| Bottom 5 rows by reads | `bottom … rows by …`<br>`(the )?… (rows\|samples\|genes) with the (lowest\|smallest) …` | Py · R · C++ · PS |
| Random sample of 10 rows | `(take a )?random sample of … rows`<br>`(pick\|choose) … random rows` | Py · R · C++ · PS |
| Remove duplicate rows | `(remove\|drop\|delete) duplicate (rows\|records\|entries)` | Py · R · C++ · PS |
| Remove duplicates by sample | `(remove\|drop\|delete) duplicates (by\|of\|in) …`<br>`keep one row (per\|for each) …` | Py · R · C++ · PS |

## Arithmetic

| Example | Other ways to say it | Languages |
|---|---|---|
| 15 percent of 80 | `…( percent\|%) of …` | Py · R · C++ · PS |
| what percent of 80 is 12 | `what percent(age)? of … is …`<br>`what percent is … of …`<br>`… as a percent(age)? of …` | Py · R · C++ · PS |
| percent change from 40 to 50 | `percent(age)? change from … to …`<br>`percent(age)? (increase\|decrease) from … to …` | Py · R · C++ · PS |
| ratio of 3 to 4 | `ratio of … to …` | Py · R · C++ · PS |
| reciprocal of 8 | `reciprocal of …`<br>`inverse of the number …` | Py · R · C++ · PS |
| absolute value of -7.5 | `absolute value of …` | Py · R · C++ · PS |
| integer division of 17 by 5 | `integer division of … by …`<br>`… divided by … rounded down`<br>`whole number part of … divided by …` | Py · R · C++ · PS |
| remainder of 17 divided by 5 | `remainder (of\|when) … (is )?(divided by\|by) …`<br>`… mod …` | Py · R · C++ · PS |
| 4th root of 81 | `…(th\|st\|nd\|rd) root of …` | Py · R · C++ · PS |
| log base 2 of 1024 | `log(arithm)? base … of …`<br>`log(arithm)? of … (in\|with\|to) base …` | Py · R · C++ · PS |
| round 3.14159 to 2 decimal places | `round … to … (decimal places\|decimals\|digits\|places)`<br>`… rounded to … (decimal places\|decimals\|digits\|places)` | Py · R · C++ · PS |
| floor of 7.8 | `floor of …`<br>`… rounded down` | Py · R · C++ · PS |
| ceiling of 7.2 | `ceiling of …`<br>`… rounded up` | Py · R · C++ · PS |
| average of 7 and 10 | `average of … and …`<br>`mean of … and …` | Py · R · C++ · PS |
| difference between 12 and 30 | `difference between … and …` | Py · R · C++ · PS |

## Numbers

| Example | Other ways to say it | Languages |
|---|---|---|
| prime factors of 360 | `prime factori(s\|z)ation of …`<br>`prime factors of …`<br>`factori(s\|z)e … into primes` | Py · R · C++ · PS |
| divisors of 36 | `(divisors\|factors) of …`<br>`what divides …` | Py · R · C++ · PS |
| sum of the digits of 98765 | `sum of (the )?digits (of\|in) …`<br>`digit sum of …` | Py · R · C++ · PS |
| number of digits in 2 to the power of 100 | `number of digits (of\|in) …`<br>`how many digits (does )?… (has\|have)` | Py · R · C++ · PS |
| convert 42 to binary | `(convert )?… (to\|in) binary`<br>`binary (of\|for) …` | Py · R · C++ · PS |
| convert 255 to hex | `(convert )?… (to\|in) hex(adecimal)?`<br>`hex(adecimal)? (of\|for) …` | Py · R · C++ · PS |
| convert binary 101101 to decimal | `(convert )?binary … to decimal`<br>`decimal value of binary …` | Py · R · C++ · PS |
| 10 choose 3 | `… choose …`<br>`combinations of … (from\|out of) …`<br>`number of ways to choose … (from\|out of) …`<br>`how many ways (are there )?to (choose\|pick) … (from\|out of) …`<br>`binomial coefficient of … and …` | Py · R · C++ · PS |
| permutations of 3 from 10 | `permutations of … (from\|out of) …`<br>`… permute …`<br>`number of ways to arrange … (from\|out of) …` | Py · R · C++ · PS |
| is 144 a perfect square | `is … a perfect square` | Py · R · C++ · PS |
| is 91 divisible by 7 | `is … divisible by …`<br>`does … divide …` | Py · R · C++ · PS |
| greatest common divisor of 84 and 36 | `(gcd\|greatest common divisor\|highest common factor\|hcf) of … and …` | Py · R · C++ · PS |
| least common multiple of 4 and 6 | `(lcm\|least common multiple\|lowest common multiple) of … and …` | Py · R · C++ · PS |
| 10th prime | `…(th\|st\|nd\|rd) prime [number]` | Py · R · C++ · PS |
| first 12 primes | `first … primes`<br>`first … prime numbers` | Py · R · C++ · PS |
| first 10 square numbers | `first … (square\|squared) numbers`<br>`first … squares` | Py · R · C++ · PS |
| first 10 triangular numbers | `first … triangular numbers` | Py · R · C++ · PS |
| collatz sequence of 27 | `collatz sequence (of\|for\|from\|starting at) …` | Py · R · C++ · PS |

## Lists & summaries

| Example | Other ways to say it | Languages |
|---|---|---|
| sum of 4, 8, 15, 16, 23, 42 | `(sum\|total) of …` | Py · R · C++ · PS |
| product of 2, 3, 4 | `product of …` | Py · R · C++ · PS |
| mean of 4, 8, 15, 16, 23, 42 | `(mean\|average) of …` | Py · R · C++ · PS |
| median of 3, 1, 4, 1, 5, 9 | `median of …` | Py · R · C++ · PS |
| mode of 1, 2, 2, 3, 3, 3 | `mode of …` | Py · R · C++ · PS |
| standard deviation of 2, 4, 4, 4, 5, 5, 7, 9 | `(standard deviation\|sd) of …` | Py · R · C++ · PS |
| variance of 2, 4, 4, 4, 5, 5, 7, 9 | `variance of …` | Py · R · C++ · PS |
| largest of 3, 17, 8 | `(maximum\|max\|largest\|biggest) (value )?(of\|in) …` | Py · R · C++ · PS |
| smallest of 3, 17, 8 | `(minimum\|min\|smallest) (value )?(of\|in) …` | Py · R · C++ · PS |
| range of 3, 17, 8 | `range of …` | Py · R · C++ · PS |
| geometric mean of 2, 8, 4 | `geometric mean of …` | Py · R · C++ · PS |
| harmonic mean of 40, 60 | `harmonic mean of …` | Py · R · C++ · PS |
| how many numbers in 3, 5, 7, 9 | `(how many numbers (are )?in\|count of\|length of\|number of values in) …` | Py · R · C++ · PS |
| standard error of 5, 7, 8, 9, 10 | `standard error (of the mean )?of …` | Py · R · C++ · PS |
| coefficient of variation of 5, 7, 8, 9, 10 | `coefficient of variation of …` | Py · R · C++ · PS |
| interquartile range of 1, 3, 5, 7, 9, 11 | `(iqr\|interquartile range) of …` | Py · R · C++ · PS |
| 90th percentile of 2, 4, 6, 8, 10, 12 | `…(th\|st\|nd\|rd) percentile of …` | Py · R · C++ · PS |
| quartiles of 1, 3, 5, 7, 9, 11, 13 | `quartiles of …`<br>`five number summary of …` | Py · R · C++ · PS |
| cumulative sum of 1, 2, 3, 4, 5 | `(cumulative sum\|running total) of …` | Py · R · C++ · PS |
| sort 5, 3, 9, 1 | `sort … [in ascending order\|ascending]`<br>`put … in order` | Py · R · C++ · PS |
| sort 5, 3, 9, 1 descending | `sort … (descending\|in descending order\|from largest to smallest\|largest first)` | Py · R · C++ · PS |
| reverse 1, 2, 3, 4 | `reverse (the order of )?…` | Py · R · C++ · PS |
| z-scores of 2, 4, 4, 4, 5, 5, 7, 9 | `z(-\| )?scores (of\|for) …`<br>`standardi(s\|z)e …` | Py · R · C++ · PS |
| normalize 10, 20, 15, 30 | `normali(s\|z)e …`<br>`rescale … to (0 to 1\|0-1\|between 0 and 1)`<br>`min(-\| )max scale …` | Py · R · C++ · PS |
| weighted average of 80, 90, 70 with weights 0.5, 0.3, 0.2 | `weighted (average\|mean) of … with weights …` | Py · R · C++ · PS |
| covariance of 1, 2, 3, 4 and 2, 4, 5, 9 | `covariance (of\|between) … and …` | Py · R · C++ · PS |
| 95% confidence interval for the mean of 5.1, 4.9, 5.6, 5.8, 6.0, 5.4 | `…% confidence interval (for\|of) (the mean of )?…`<br>`confidence interval (for\|of) (the mean of )?…` | Py · R · C++ · PS |

## Sequences & vectors

| Example | Other ways to say it | Languages |
|---|---|---|
| arithmetic sequence starting at 3 with difference 4 for 10 terms | `arithmetic sequence (starting at\|from\|with first term) … (with\|and) (common )?difference … (for\|with) … terms` | Py · R · C++ · PS |
| geometric sequence starting at 2 with ratio 3 for 8 terms | `geometric sequence (starting at\|from\|with first term) … (with\|and) (common )?ratio … (for\|with) … terms` | Py · R · C++ · PS |
| dot product of [1, 2, 3] and [4, 5, 6] | `dot product of … and …`<br>`scalar product of … and …` | Py · R · C++ · PS |
| cross product of [1, 0, 0] and [0, 1, 0] | `cross product of … and …`<br>`vector product of … and …` | Py · R · C++ · PS |
| magnitude of the vector [3, 4, 12] | `(norm\|length\|magnitude) of (the )?vector …`<br>`(norm\|magnitude) of …` | Py · R · C++ · PS |
| angle between [1, 0] and [1, 1] | `angle between (the vectors )?… and …` | Py · R · C++ · PS |
| distance between (1, 2) and (4, 6) | `distance (between\|from) … (and\|to) …` | Py · R · C++ · PS |
| midpoint of (1, 2) and (4, 6) | `midpoint (of\|between) … and …` | Py · R · C++ · PS |
| line through (1, 2) and (3, 8) | `slope (of the line )?(between\|through) … and …`<br>`(equation of the )?line through … and …` | Py · R · C++ · PS |

## Geometry & trigonometry

| Example | Other ways to say it | Languages |
|---|---|---|
| area of a circle with radius 3 | `area of [a] circle (with\|of) radius …`<br>`circle area (with )?radius …` | Py · R · C++ · PS |
| area of a circle with diameter 10 | `area of [a] circle (with\|of) diameter …` | Py · R · C++ · PS |
| circumference of a circle with radius 3 | `circumference of [a] circle (with\|of) radius …`<br>`perimeter of [a] circle (with\|of) radius …` | Py · R · C++ · PS |
| area of a rectangle 4 by 7 | `area of [a] rectangle (with width … and height …\|… by …)`<br>`area of [a] … by … rectangle` | Py · R · C++ · PS |
| perimeter of a rectangle 4 by 7 | `perimeter of [a] rectangle (with width … and height …\|… by …)` | Py · R · C++ · PS |
| area of a square with side 5 | `area of [a] square (with\|of) side …` | Py · R · C++ · PS |
| area of a triangle with base 6 and height 4 | `area of [a] triangle (with\|of) base … and height …` | Py · R · C++ · PS |
| area of a triangle with sides 3, 4 and 5 | `area of [a] triangle (with\|of) sides …, …(,\| and) …` | Py · R · C++ · PS |
| area of a trapezoid with bases 3 and 5 and height 4 | `area of [a] trapezoid with (sides\|bases) … and … and height …` | Py · R · C++ · PS |
| volume of a sphere with radius 2 | `volume of [a] sphere (with\|of) radius …` | Py · R · C++ · PS |
| surface area of a sphere with radius 2 | `surface area of [a] sphere (with\|of) radius …` | Py · R · C++ · PS |
| volume of a cube with side 3 | `volume of [a] cube (with\|of) side …` | Py · R · C++ · PS |
| volume of a box 2 by 3 by 4 | `volume of [a] (box\|cuboid\|rectangular prism) … by … by …` | Py · R · C++ · PS |
| volume of a cylinder with radius 2 and height 5 | `volume of [a] cylinder (with\|of) radius … and height …` | Py · R · C++ · PS |
| surface area of a cylinder with radius 2 and height 5 | `surface area of [a] cylinder (with\|of) radius … and height …` | Py · R · C++ · PS |
| volume of a cone with radius 2 and height 6 | `volume of [a] cone (with\|of) radius … and height …` | Py · R · C++ · PS |
| hypotenuse of 3 and 4 | `hypotenuse (of\|with legs\|for sides) … and …` | Py · R · C++ · PS |
| other side of a right triangle with hypotenuse 13 and side 5 | `(other side\|missing side\|leg) of [a] right triangle with hypotenuse … and (side\|leg) …` | Py · R · C++ · PS |
| convert 180 degrees to radians | `(convert )?… degrees (to\|in) radians` | Py · R · C++ · PS |
| convert pi/2 radians to degrees | `(convert )?… radians (to\|in) degrees` | Py · R · C++ · PS |
| sine of 30 degrees | `(sin\|sine) of … degrees` | Py · R · C++ · PS |
| cosine of 60 degrees | `(cos\|cosine) of … degrees` | Py · R · C++ · PS |
| tangent of 45 degrees | `(tan\|tangent) of … degrees` | Py · R · C++ · PS |

## Algebra

| Example | Other ways to say it | Languages |
|---|---|---|
| quadratic with a = 1, b = -3, c = 2 | `(solve the )?quadratic (equation )?(with )?a = …,? b = …,? (and )?c = …` | Py · R · C++ · PS |
| vertex of the parabola with a = 2, b = -8, c = 3 | `vertex of (the parabola )?(with )?a = …,? b = …,? (and )?c = …` | Py · R · C++ · PS |
| roots of the polynomial with coefficients 1, -6, 11, -6 | `roots of (the )?polynomial (with coefficients )?…`<br>`zeros of (the )?polynomial (with coefficients )?…` | Py · R |
| solve x + y = 10 and x - y = 2 together | `solve … and … (together\|simultaneously)`<br>`solve the (system\|equations) … and …`<br>`(simultaneous\|system of) equations … and …` | Py · R · C++ · PS |
| partial fractions of 1/(x^2 - 1) | `partial fractions (of\|for) …`<br>`decompose … into partial fractions` | Py |
| evaluate x^2 + 3x - 4 at x = 2 | `(evaluate\|value of) … (at\|when\|for) … = …`<br>`(evaluate\|value of) … (when\|for\|with) … (is\|equals) …` | Py · R · C++ · PS |

## Calculus

| Example | Other ways to say it | Languages |
|---|---|---|
| partial derivative of x^2*y + sin(y) with respect to y | `partial derivative of … with respect to …`<br>`d(…)/d…` | Py · R · C++ |
| gradient of x^2*y + y^3 | `gradient of …` | Py · R · C++ |
| hessian of x^3 + x*y^2 | `hessian (matrix )?of …` | Py · R · C++ |
| taylor series of exp(x) around x = 0 up to order 5 | `(taylor\|power) series (of\|for) … (around\|at\|about\|near) … = … (up to\|to\|of) order …`<br>`(taylor\|power) series (of\|for) … (around\|at\|about\|near) … = …`<br>`maclaurin series (of\|for) … (up to\|to\|of) order …`<br>`maclaurin series (of\|for) …` | Py · R · C++ |
| tangent line to x^3 - 2x at x = 1 | `tangent line (to\|of) … at … = …`<br>`equation of the tangent (to\|of) … at … = …` | Py · R · C++ · PS |
| critical points of x^3 - 3x | `(critical points\|stationary points\|extrema\|turning points\|local (maximum\|minimum\|max\|min)s?) of …`<br>`(maximum\|minimum) of …` | Py · R · C++ · PS |
| area between x^2 and x from 0 to 1 | `area between … and … from … to …` | Py · R · C++ · PS |
| double integral of x*y for x from 0 to 1 and y from 0 to 2 | `double integral of … (for\|over\|with) … from … to … and … from … to …` | Py · R · C++ · PS |
| solve dy/dx = x - y with y(0) = 1 to x = 2 | `solve dy/dx = … (with\|from\|starting at\|where) y(…) = … (to\|until\|up to) x = …`<br>`solve the differential equation dy/dx = … (with\|from\|starting at\|where) y(…) = … (to\|until\|up to) x = …` | Py · R · C++ · PS |
| newton's method for x^3 - 2x - 5 starting at 2 | `newton'?s method (for\|on) … (starting at\|from\|with) … = …`<br>`newton'?s method (for\|on) … (starting at\|from) …` | Py · R · C++ · PS |
| root of cos(x) - x between 0 and 1 | `root of … between … and …`<br>`zero of … between … and …` | Py · R · C++ · PS |
| sum of 1/n^2 for n from 1 to infinity | `sum of … for … from … to infinity`<br>`infinite sum of … for … from …` | Py · R · C++ · PS |
| table of x^2 - 1 from 0 to 2 step 0.5 | `table of (values of )?… (for\|from) … = … to … (step\|in steps of\|every) …`<br>`table of (values of )?… from … to … (step\|in steps of\|every) …` | Py · R · C++ · PS |

## Matrices

| Example | Other ways to say it | Languages |
|---|---|---|
| identity matrix of size 3 | `… by … identity matrix`<br>`identity matrix (of size\|with size\|size) …` | Py · R · C++ · PS |
| 3 by 2 matrix of zeros | `… by … matrix of (zeros\|zeroes)`<br>`(zero\|zeros) matrix of size … by …` | Py · R · C++ · PS |
| trace of A | `trace of …` | Py · R · C++ · PS |
| A to the power 3 | `… to the power (of )?…`<br>`raise … to the power (of )?…` | Py · R · C++ · PS |
| add A and B | `(add\|sum of) (the matrices )?… and …`<br>`… plus …` | Py · R · C++ · PS |
| A minus B | `subtract … from …`<br>`… minus …` | Py · R · C++ · PS |
| 3 times the matrix A | `… times (the matrix )?…`<br>`multiply (the matrix )?… by the number …` | Py · R · C++ · PS |
| singular values of A | `(svd\|singular value decomposition) of …`<br>`singular values of …` | Py · R · PS |
| qr decomposition of A | `qr decomposition of …` | Py · R · PS |
| lu decomposition of A | `lu decomposition of …` | Py · R · PS |
| cholesky of A | `cholesky (decomposition )?of …` | Py · R · C++ · PS |
| pseudo inverse of A | `(pseudo(-\| )?inverse\|moore(-\| )penrose inverse) of …` | Py · R · PS |
| condition number of A | `condition number of …` | Py · R · PS |
| frobenius norm of A | `(frobenius )?norm of (the matrix )?…` | Py · R · C++ · PS |
| outer product of [1, 2] and [3, 4, 5] | `outer product of … and …` | Py · R · C++ · PS |

## Probability

| Example | Other ways to say it | Languages |
|---|---|---|
| probability of exactly 3 successes in 10 trials with p = 0.5 | `probability of (exactly )?… successes in … trials with (p\|probability) = …`<br>`binomial probability of … (in\|out of) … (with\|at) (p\|probability) = …` | Py · R · C++ · PS |
| probability of at most 3 successes in 10 trials with p = 0.5 | `probability of at most … successes in … trials with (p\|probability) = …` | Py · R · C++ · PS |
| probability of at least 8 successes in 10 trials with p = 0.5 | `probability of at least … successes in … trials with (p\|probability) = …` | Py · R · C++ · PS |
| poisson probability of 2 with mean 3 | `poisson probability of … (with\|for) (mean\|rate\|lambda) …`<br>`probability of … events (with\|when the) (mean\|rate\|average) (is )?…` | Py · R · C++ · PS |
| probability below 130 with mean 100 and sd 15 | `(normal )?probability (of a value )?(below\|less than\|under) … (with\|for a normal (distribution )?with) mean … and (sd\|standard deviation) …` | Py · R · C++ · PS |
| probability above 130 with mean 100 and sd 15 | `(normal )?probability (of a value )?(above\|more than\|greater than\|over) … (with\|for a normal (distribution )?with) mean … and (sd\|standard deviation) …` | Py · R · C++ · PS |
| probability between 85 and 115 with mean 100 and sd 15 | `(normal )?probability (of a value )?between … and … (with\|for a normal (distribution )?with) mean … and (sd\|standard deviation) …` | Py · R · C++ · PS |
| z-score of 130 with mean 100 and sd 15 | `z(-\| )?score (of\|for) … (with\|when the) mean (is )?… and (sd\|standard deviation) (is )?…` | Py · R · C++ · PS |
| 95th percentile of a normal distribution with mean 100 and sd 15 | `…(th\|st\|nd\|rd) percentile of a normal (distribution )?with mean … and (sd\|standard deviation) …` | Py · R · C++ · PS |
| t critical value for 95% confidence with 10 degrees of freedom | `t critical value (for\|at) …% (confidence )?(with\|and) … degrees of freedom` | Py · R · C++ · PS |
| p-value for t = 2.3 with 15 degrees of freedom | `p(-\| )?value (of\|for) t = … with … degrees of freedom` | Py · R · C++ · PS |
| p-value for z = 1.96 | `p(-\| )?value (of\|for) z = …` | Py · R · C++ · PS |
| p-value for chi-square = 7.8 with 3 degrees of freedom | `p(-\| )?value (of\|for) (chi(-\| )?square\|chi2) = … with … degrees of freedom` | Py · R · C++ · PS |
| chi-square critical value at alpha 0.05 with 3 degrees of freedom | `chi(-\| )?square critical value (at\|for) (alpha\|significance) … with … degrees of freedom` | Py · R · C++ · PS |
| expected value of 1, 2, 3, 4, 5, 6 with probabilities 0.1, 0.1, 0.1, 0.1, 0.1, 0.5 | `expected value of … with probabilities …` | Py · R · C++ · PS |
| posterior probability with prior 0.01, true positive rate 0.9 and false positive rate 0.05 | `posterior probability with prior …,? (hit rate\|true positive rate\|likelihood) …,? and false positive rate …` | Py · R · C++ · PS |

## Units & money

| Example | Other ways to say it | Languages |
|---|---|---|
| simple interest on 1000 at 5 percent for 3 years | `simple interest on … at … percent for … years` | Py · R · C++ · PS |
| future value of 1000 at 5 percent for 10 years compounded 12 times a year | `(compound interest\|future value) (on\|of) … at … percent for … years compounded … times (a\|per) year`<br>`(compound interest\|future value) (on\|of) … at … percent for … years` | Py · R · C++ · PS |
| monthly payment for a loan of 200000 at 4 percent for 30 years | `monthly payment (for\|on) a loan of … at … percent for … years` | Py · R · C++ · PS |
| convert 37 celsius to fahrenheit | `(convert )?… (celsius\|degrees celsius\|°c\|c) (to\|in) (fahrenheit\|°f\|f)` | Py · R · C++ · PS |
| convert 98.6 fahrenheit to celsius | `(convert )?… (fahrenheit\|degrees fahrenheit\|°f\|f) (to\|in) (celsius\|°c\|c)` | Py · R · C++ · PS |
| convert 25 celsius to kelvin | `(convert )?… (celsius\|degrees celsius) (to\|in) kelvin` | Py · R · C++ · PS |
| convert 10 km to miles | `(convert )?… (km\|kilometers\|kilometres) (to\|in) miles` | Py · R · C++ · PS |
| convert 26.2 miles to km | `(convert )?… miles (to\|in) (km\|kilometers\|kilometres)` | Py · R · C++ · PS |
| convert 70 kg to pounds | `(convert )?… (kg\|kilograms\|kilos) (to\|in) (pounds\|lb\|lbs)` | Py · R · C++ · PS |
| convert 150 pounds to kg | `(convert )?… (pounds\|lb\|lbs) (to\|in) (kg\|kilograms\|kilos)` | Py · R · C++ · PS |
| convert 180 cm to inches | `(convert )?… (cm\|centimeters\|centimetres) (to\|in) (inches\|in)` | Py · R · C++ · PS |
| convert 12 inches to cm | `(convert )?… (inches\|inch) (to\|in) (cm\|centimeters\|centimetres)` | Py · R · C++ · PS |
| convert 10 liters to gallons | `(convert )?… (liters\|litres\|l) (to\|in) (us )?gallons` | Py · R · C++ · PS |
| convert 500 ml to fluid ounces | `(convert )?… (ml\|milliliters\|millilitres) (to\|in) (fluid ounces\|fl oz)` | Py · R · C++ · PS |
| convert 2 moles to molecules | `(convert )?… (moles\|mol) (to\|in) molecules` | Py · R · C++ · PS |
| molarity of 5.85 grams of a solute with molar mass 58.44 in 0.5 liters | `molarity of … (g\|grams) of [a] (substance\|solute) with molar mass … in … (l\|liters\|litres)` | Py · R · C++ · PS |
| dilute 10 to 2 with a final volume of 50 | `dilute … (to\|down to) … (with\|for) [a] final volume (of )?…`<br>`c1v1 with c1 = …,? c2 = …,? (and )?v2 = …` | Py · R · C++ · PS |

## Complex numbers

| Example | Other ways to say it | Languages |
|---|---|---|
| modulus of 3 + 4i | `(modulus\|absolute value\|magnitude) of … + …i` | Py · R · C++ · PS |
| argument of 1 + 1i | `(argument\|angle\|phase) of … + …i` | Py · R · C++ · PS |
| polar form of 1 + 1i | `polar form of … + …i` | Py · R · C++ · PS |
| multiply (2 + 3i) by (4 + 5i) | `(multiply\|product of) (… + …i) (and\|by\|times) (… + …i)` | Py · R · C++ · PS |

## Lab calculations

| Example | Other ways to say it | Languages |
|---|---|---|
| how much of a 10 stock to make 50 of 1 | `(how much\|volume) of (a )?… (stock )?(to make\|for\|needed for) … (of\|at) …` | Py · R · C++ · PS |
| molarity of 5 g in 250 ml with molar mass 58.44 | `molarity of … (g\|grams) in … (ml\|milliliters) with (a )?molar mass (of )?…`<br>`concentration of … g in … ml with molar mass …` | Py · R · C++ · PS |
| grams needed for 100 ml of 0.5 M with molar mass 58.44 | `(mass\|grams\|how many grams) (needed \|of solute )?(for\|to make) … (ml\|mL) of (a )?… (m\|M\|molar)( solution)? with (a )?molar mass (of )?…` | Py · R · C++ · PS |
| pH of a buffer with pKa 4.76, acid 0.1 and base 0.2 | `(ph\|pH) of a buffer with pka …(,)? (acid\|weak acid) … and (base\|conjugate base\|salt) …`<br>`henderson(-\| )hasselbalch with pka …(,)? acid … and base …` | Py · R · C++ · PS |
| Michaelis-Menten rate at substrate 5 with Vmax 10 and Km 2 | `michaelis(-\| )menten (rate\|velocity) (at\|with) (a )?substrate (of )?…(,)? (with )?vmax … and km …` | Py · R · C++ · PS |
| amount left of 100 after 10 hours with a half-life of 3 hours | `(amount\|activity) (left\|remaining) (of\|from) … after … (hours\|days\|minutes\|years\|seconds) with (a )?half(-\| )life (of )?…( (hours\|days\|minutes\|years\|seconds))?` | Py · R · C++ · PS |
| doubling time from 1000 to 8000 in 6 hours | `doubling time (from\|of) … to … in …( (hours\|days\|minutes\|generations))?` | Py · R · C++ · PS |
| cells per ml from 120 cells counted in 4 squares with a dilution of 2 | `cells per ml (from\|with) … cells (counted )?in … squares( with (a )?dilution (factor )?(of )?…)?` | Py · R · C++ · PS |
| copies in 10 ng of a 3000 bp plasmid | `(number of \|how many )?copies (of dna )?in … ng of (a )?… (bp\|base pairs?)( (plasmid\|fragment\|amplicon\|genome\|insert\|vector))?` | Py · R · C++ · PS |
| DNA concentration from A260 of 0.5 with a dilution of 10 | `(dna\|dsdna\|rna\|ssdna\|oligo) concentration (from\|with\|at) (an )?a260 (of )?…( with (a )?dilution (factor )?(of )?…)?` | Py · R · C++ · PS |
| concentration from absorbance 0.8 with epsilon 6220 | `concentration from (an )?absorbance (of )?… with (an )?(extinction coefficient\|epsilon\|molar absorptivity) (of )?…( and (a )?path (length )?(of )?…( cm)?)?` | Py · R · C++ · PS |
| rcf at 3000 rpm with a radius of 10 cm | `(rcf\|g(-\| )?force\|xg) (at\|from\|of) … rpm (with\|and) (a )?(rotor )?radius (of )?…( cm)?` | Py · R · C++ · PS |
| rpm for 1000 x g with a radius of 10 cm | `rpm (for\|to get\|from) … ?(x ?g\|g\|rcf) (with\|and) (a )?(rotor )?radius (of )?…( cm)?` | Py · R · C++ · PS |
| insert mass for 50 ng of a 3000 bp vector and a 1000 bp insert at 3:1 | `insert (mass\|amount) for … ng (of )?(a )?… bp vector (and\|with) (a )?… bp insert( at (a )?…(:\| to )1( ratio)?)?` | Py · R · C++ · PS |
| BMI of 70 kg and 1.75 m | `(bmi\|body mass index) (of\|for) … kg and … m` | Py · R · C++ · PS |
| Hardy-Weinberg test with 360 AA, 480 Aa and 160 aa | `hardy(-\| )weinberg (test )?(with\|for) … (AA\|homozygous\|hom ref)(,)? … (Aa\|heterozygous\|het) and … (aa\|homozygous alt\|hom alt)` | Py · R · C++ · PS |

