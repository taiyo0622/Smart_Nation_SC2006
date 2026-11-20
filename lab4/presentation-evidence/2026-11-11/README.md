# Matching tests used in the presentation

On 11 November the six-file matching suite passed 79 tests. Fifteen were in the basis-path file, with five independent paths through `findMatches`, eight through `reapplyRanking` and two supplementary provider-data checks. Slide 9 reports this run. [Combined results](combined-tests.txt) · [Basis-path test results](basis-tests.txt) · [Historical worksheet](01-worksheet.md)

The [archived test source](matching-basis-path.test.ts) belongs at `lab3/test/matching-basis-path.test.ts` in the [presentation-era checkout](https://github.com/taiyo0622/Smart_Nation_SC2006/tree/29b0fae7de0c4ceaf65fe3a9701e82fbd04aae80/lab3). Its SHA-256 and the historical matcher’s SHA-256 match the [recorded run metadata](run-metadata.json). The metadata lists the inputs used that day. The exact hourly black-box file with the recorded digest is unavailable in this archive; the original log preserves its four observed hourly-boundary results.

Run `python3 verify_graphs.py` from this folder to validate the [historical graphs](graphs.json). The release tests, graphs and results are indexed in the [Lab 4 README](../../README.md).
