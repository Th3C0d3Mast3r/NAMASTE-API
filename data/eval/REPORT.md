# Matching quality

Model `Xenova/SapBERT-from-PubMedBERT-fulltext`, weights {"cos":0.9,"lex":0.1}. Regenerate with `npm run eval -- --write`.

- **TM2**: truth is the mapping published in the Ayurveda sheet (rows filed under a broader code; each hidden from the index while tested).
- **BIO**: truth is `gold-bio.csv`, drafted by the builder and **not yet checked by a clinician**.

## With the thresholds in use

Set in `packages/core/src/config.json`. They are stricter for BIO than the suggestion below: this test set is small and easy, and reading real matches showed many wrong ones under 0.85.

| side | confirm from | margin | reject under | tested | confirmed | of those right | could be that | rejected |
|---|---|---|---|---|---|---|---|---|
| TM2 | 0.83 | 0.05 | 0.6 | 431 | 71 | 66 (93%) | 277 | 83 |
| BIO | 0.86 | 0.05 | 0.65 | 89 | 52 | 51 (98%) | 22 | 15 |

## Ranking quality and suggested thresholds

`confirm`, `precision` and `confirmed` are the loosest thresholds that keep 90% precision on this same data.

| model | kind | cos/lex | n | top1 | top3 | top5 | confirm | precision | confirmed | low | s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| SapBERT-from-PubMedBERT-fulltext | TM2 | 1/0.0 | 431 | 54% | 68% | 74% | ≥0.86 lead 0 | 91% | 18% | 0.59 | 1 |
| SapBERT-from-PubMedBERT-fulltext | TM2 | 0.9/0.1 | 431 | 55% | 70% | 73% | ≥0.82 lead 0.05 | 91% | 19% | 0.55 | 1 |
| SapBERT-from-PubMedBERT-fulltext | TM2 | 0.8/0.2 | 431 | 54% | 70% | 74% | ≥0.79 lead 0.08 | 90% | 19% | 0.51 | 1 |
| SapBERT-from-PubMedBERT-fulltext | TM2 | 0.7/0.3 | 431 | 54% | 68% | 73% | ≥0.76 lead 0.08 | 91% | 21% | 0.47 | 1 |
| SapBERT-from-PubMedBERT-fulltext | BIO | 1/0.0 | 79 | 91% | 95% | 95% | ≥0.59 lead 0.01 | 91% | 88% | 0.59 | 1 |
| SapBERT-from-PubMedBERT-fulltext | BIO | 0.9/0.1 | 79 | 92% | 95% | 95% | ≥0.58 lead 0 | 91% | 89% | 0.58 | 1 |
| SapBERT-from-PubMedBERT-fulltext | BIO | 0.8/0.2 | 79 | 91% | 95% | 95% | ≥0.55 lead 0 | 91% | 88% | 0.55 | 1 |
| SapBERT-from-PubMedBERT-fulltext | BIO | 0.7/0.3 | 79 | 91% | 95% | 95% | ≥0.53 lead 0 | 92% | 85% | 0.53 | 1 |

## TM2: best answer was not the expected one

- Lax knee disorder (TM2) ⇒ → Polyarthritis disorder (TM2) (0.70)
- Hypoesthesia disorder (TM2) ⇒ → Numbness disorder (TM2) (0.74)
- Whole body stiffness with immobility disorder (TM2) ⇒ → Tremor disorder (TM2) (0.68)
- Short hair disorder (TM2) ⇒ → Premature greying of hair disorder (TM2) (0.60)
- lameness (bilateral) / lower limb paralysis (TM2) → Other specified paralysis disorders (TM2) (0.71)
- Foot drop disorder (TM2) ⇒ → Other specified disorders affecting the whole body (TM2) (0.56)
- Leg pain disorder (TM2) ⇒ → Flank pain disorder (TM2) (0.67)
- Numbness of foot disorder (TM2) ⇒ → Numbness disorder (TM2) (0.71)
- Calf muscle cramp disorder (TM2) ⇒ → Weakness of thighs due to vata disorder (TM2) (0.54)
- Atrophy of arm disorder (TM2) ⇒ → Other specified muscle disorders (TM2) (0.69)
- Weakness disorder (TM2) ⇒ → General debility disorder (TM2) (0.69)
- Retention of stool disorder (TM2) ⇒ → Retention of urine disorder (TM2) (0.76)
- Twitching eyebrow disorder (TM2) ⇒ → Other specified eye disorders (TM2) (0.55)
- Horripilation disorder (TM2) ⇒ → Other specified eye disorders (TM2) (0.60)
- Other specified headache disorders (TM2) → Cephalalgia disorder (TM2) (0.55)
- Sacroiliac joint stiffness disorder (TM2) ⇒ → Tremor disorder (TM2) (0.66)
- Entropion disorder (TM2) ⇒ → Ectropion disorder (TM2) (0.68)
- Impaired thoracic mobility disorder (TM2) ⇒ → Other specified childhood disorders (TM2) (0.49)
- Chest pain disorder (TM2) ⇒ → Heart pain disorder (TM2) (0.75)
- Talkativeness disorder (TM2) ⇒ → Speech disorder (TM2) (0.56)
- Dwarfism disorder (TM2) ⇒ → Penile growth disorder (TM2) (0.53)
- Scrotal pain disorder (TM2) ⇒ → Other specified male Reproductive System disorders (TM2) (0.64)
- Distention of inguinal region disorder (TM2) ⇒ → Abdominal distension disorder (TM2) (0.64)
- Chills disorder only due to Kapha (TM2) ⇒ → Fever with chills disorder (TM2) (0.70)
- Contracture disorder (TM2) ⇒ → Torticollis disorder (TM2) (0.56)
- Stiffness disorder (TM2) ⇒ → Other specified joint disorders (TM2) (0.67)
- Jaw pain disorder (TM2) ⇒ → Odontalgia disorder (TM2) (0.71)
- Ostealgia disorder (TM2) ⇒ → Odontalgia disorder (TM2) (0.65)
- Shoulder muscle atrophy disorder (TM2) ⇒ → Other specified bone, joint and muscle disorders (TM2) (0.69)
- Tympanites disorder (TM2) ⇒ → Other specified ear disorders (TM2) (0.71)
- Swollen knee deformity disorder (TM2) ⇒ → Other specified joint disorders (TM2) (0.70)
- Lameness (unilateral) disorder (TM2) ⇒ → Paraplegia disorder (TM2) (0.71)
- Tongue paralysis disorder (TM2) ⇒ → Indistinct- abnormal voice disorder (TM2) (0.57)
- Total body paralysis disorder (TM2) ⇒/Quadriplegia (TM2) → Paraplegia disorder (TM2) (0.66)
- Lock-jaw disorder (TM2) ⇒ → Other specified bone, joint and muscle disorders (TM2) (0.67)
- Bloodshot eye disorder (TM2) ⇒ → Ocular hyperemia disorder (TM2) (0.67)
- Cracking body pain disorder (TM2) ⇒ → Fever with body pain disorder (TM2) (0.64)
- Insatiation disorder (TM2) ⇒ → Insanity disorder (TM2) (0.68)
- Internal burning sensation disorder (TM2) ⇒ → Other specified disorders affecting the whole body (TM2) (0.79)
- Painful acid eructatons disorder (TM2) ⇒ → Other specified disorders affecting the whole body (TM2) (0.56)

## BIO: best answer was not the expected one

- Dandruff → Weathered hair (0.49)
- Ear infection → Tuberculosis of ear (0.62)
- Hyperacidity → Acid hypersecretion (0.74)
- Dengue → Severe dengue (0.87)
- Black stains of teeth → Nonfluoride enamel opacities (0.59)
- Dog bite → Intentional self-harm by being bitten by animal (0.62)
