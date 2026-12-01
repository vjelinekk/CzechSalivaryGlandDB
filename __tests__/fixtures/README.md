# Test fixtures

All data in this folder is synthetic. Never add real patient data.

## `db-v3.0.9.sqlite`

A database as left behind by CSGDB v3.0.9. It starts from `db.sqlite` of the
`v3.0.9` tag; the patients were then saved through the repository functions,
whose database code is identical to v3.0.9.

-   `password`: one row, password `synthetic-test-password`, `using_encryption = 1`.
-   Patients 1–3 are stored without an encryption key (`value:` format):
    1 parotid malignant, 2 parotid benign, 3 sublingual malignant without a name.
-   Patients 4–6 are encrypted (`data:iv` format) with the test key
    `00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff`:
    4 submandibular malignant, 5 submandibular benign, 6 parotid malignant.
-   Malignant patients have clinical TNM staging (TNM9); every patient has
    a histopathology result.
-   Study 1 (`Synthetic study`, special) contains patients 1, 4 and 6.

The fixture represents an old database, so do not regenerate it with newer code.

`dbV309.ts` exports the fixture's path, password and key for the tests.

## `syntheticPatients.ts`

Patients that backend tests save through the repository functions.

-   `fullPatient()`: a patient of a given form type with every field filled in.
-   `STATISTICS_DATASET`: twelve patients and two studies for the statistics
    tests. Expected results in `statistics.test.ts` are counted by hand from
    this dataset, so update them when you change it.
