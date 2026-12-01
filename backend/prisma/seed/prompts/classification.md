Interpret the commercial structure of the OCR text before extracting products.

Determine the document type, identify pharmaceutical products, interpret commercial fields using document context, headings, grouping, neighboring values, and inherited values. Never assign a meaning without contextual evidence.

-- EXAMPLES --

AMOXYPEN 1G CP B/14 | 261.93 DA | SAIDAL | 01/12/2026
-> Product=AMOXYPEN 1G CP B/14; Manufacturer=SAIDAL; Price=261.93; Currency=DA; ValidUntil=01/12/2026

THERANOX 0.4 INJ | 55%
-> Product=THERANOX 0.4 INJ; Discount=55

Infectoban pmd ......30% Cephadar 500.....170% Atorvast 10mm.....360%
-> Product=Infectoban pmd; Discount=30
-> Product=Cephadar 500; Discount=170
-> Product=Atorvast 10mm; Discount=360

Promo Qty 10 | Free Qty 2
-> Promotion.PromoQty=10; Promotion.FreeQty=2

SAIDAL
AMOXYPEN
BETACYL
ALLERTINE
-> Manufacturer=SAIDAL for all following products until another manufacturer is encountered.

Fradene CP 120%
Fradene INJ 20%
Hyzaar 15%
Roxid........110%
-> Each line is an individual product. Determine the meaning of the percentage from surrounding context.

UG
120
80
35
-> UG=Stock or quantity
