# Coach Loop 2.17.1 (build v242)

Small fixes to how pasted plans are read, found while testing 2.17 with trickier AI answers.

- **C2 Rower** keeps its name. 2.17 took "C2" for a superset label.
- **Supersets of three** that name each other in turn are kept together.
- **"1. Barbell Row"** finds your Barbell Row even if an older paste saved the name with the number.
- **RPE one column late** is saved as the target effort, not as a note.
- **A table** that starts with the FITLOG tag is read.
- **No mixed messages**: a pair found from A1 and A2 is no longer also called lost.

The FITLOG format is unchanged. Older backups still open, and everything stays on your device.
