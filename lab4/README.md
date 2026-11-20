# Lab 4 — Implementation and testing

| Deliverable | Where to find it |
| --- | --- |
| Working prototype and source code | [Setup and startup](../lab3/README.md) · [Backend](../lab3/src/) · [Frontend](../lab3/frontend/src/) |
| Test cases and results | [Black-box design and results](../lab3/docs/MATCHING_TESTING.md) · [Basis-path worksheet](basis-path-evidence/01-worksheet.md) · [Executable cases](../lab3/test/) |
| Coding-agent exercises | [Two reflections (PDF)](coding-agent-exercise/SC2006_Lab_4_Reflections.pdf) · [Reconstruction](coding-agent-exercise/3.3.2/REPORT.md) · [Refactoring](coding-agent-exercise/3.3.3/REPORT.md) |
| Demo script, slides and video | [Demo materials](3.4/README.md) |

## Which test result goes with which version?

| Version | Independent paths through `findMatches` and `reapplyRanking` | Six-file matching suite |
| --- | --- | --- |
| 11 November, as presented | 5 + 8 = 13 paths, plus 2 supplementary callback checks | [79 passed](presentation-evidence/2026-11-11/combined-tests.txt) · [Presentation evidence](presentation-evidence/2026-11-11/README.md) |
| 20 November, release implementation | 4 + 8 = 12 paths | [77 passed](basis-path-evidence/combined-tests.txt) · [Release worksheet](basis-path-evidence/01-worksheet.md) |

The presentation used an earlier matcher that reported whether linked centres had provider data. The release matcher reads the published local catalogue and no longer makes that decision. The 20 November coursework selection passed all 13 black-box and 12 basis-path cases. Those 25 cases are included in the 77-test run. [Coursework results](basis-path-evidence/coursework-tests.txt) · [Run commands and file hashes](basis-path-evidence/run-metadata.json)

The 64-test figure in the Lab 4 preparation script comes from the 31 October reconstruction exercise, before either basis-path run. [Reconstruction report](coding-agent-exercise/3.3.2/REPORT.md)
