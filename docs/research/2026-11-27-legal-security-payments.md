# Legal, security and payments facts before the first paying organisation

Background for a business plan, not legal or tax advice. Every source below was read on 2026-11-27. "Pending verification" means I could not confirm the point at the official source today. "Secondary" marks law-firm, vendor-blog or press sources. Points marked LAWYER or ACCOUNTANT need a professional before acting.

Official law texts used were downloaded from Función Pública's gestor normativo and searched locally (plain-text copies are in the scratchpad folder `legal-txt`).

## 1. Colombia data protection

**Roles.** The responsable decides on the database or the processing; the encargado processes on the responsable's behalf (Ley 1581, art. 3). https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981 (read 2026-11-27)

- Responsable duties (art. 17): keep proof of authorisation, inform purposes and rights, keep data secure and accurate, handle queries and claims, adopt an internal policy manual, and tell the authority about security-code violations (letter n). Encargado duties (art. 18): security, updates within 5 business days, handle queries and claims, report security violations to the SIC (letter k). Same URL (read 2026-11-27)
- **When a university is the customer:** by those definitions the university is the responsable for its students' data and the platform is the encargado; the AI and hosting providers are the platform's sub-processors. For learners who sign up directly, or for marketplace buyers, the platform is itself the responsable. This reading is mine from the definitions. LAWYER to confirm per contract.
- **Contract needed:** a "contrato de transmisión" stating the scope of processing, the encargado's activities and obligations, with at least: apply the legal principles, safeguard security, keep confidentiality. With that contract, transmissions to an encargado (inside or outside Colombia) need no notice to or consent from the data subject (Decreto 1377, arts. 24-25, compiled in Decreto 1074 de 2015). https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=53646 (read 2026-11-27)

**Authorisation.** Prior, informed, obtained by a means that can be consulted later (Ley 1581, art. 9); valid in writing, orally or by unequivocal conduct; silence never counts (Decreto 1377, art. 7). Both URLs above (read 2026-11-27)

**Sensitive data.** Art. 5 lists biometric data expressly as sensitive. Processing needs explicit authorisation, the person must be told they are not obliged to authorise, and no activity may be conditioned on supplying sensitive data (Ley 1581 arts. 5-6; Decreto 1377 art. 6). Same URLs (read 2026-11-27)

- **Is a voice recording biometric when not used to identify?** The law does not define "biometric" and I found no SIC concept on voice: pending verification against sic.gov.co (conceptos de la Delegatura de Protección de Datos). Conservative plan: treat voice as sensitive, get explicit separate consent, offer a text-only path so the service is not conditioned on voice, and do not build voiceprints. LAWYER.
- The government reform bill would change this area (see below).

**Minors.** Processing is prohibited except public data, and allowed only if it serves the minor's best interest and fundamental rights; the legal representative authorises after hearing the minor (Ley 1581 art. 7; Decreto 1377 art. 12). Same URLs (read 2026-11-27). First-semester university students can be 16-17: needs a guardian-consent flow or an institution-side basis. LAWYER.

**Policy and notice.** The política de tratamiento must contain: identity and contact of the responsable, processing and purposes, rights, the area handling requests, the procedure, and effective date and database term (Decreto 1377 art. 13). The aviso de privacidad points to the policy and, for sensitive data, says answering is optional (arts. 14-15). https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=53646 (read 2026-11-27)

**International transfers.** Transfers to countries without adequate protection are prohibited, with exceptions such as express consent (Ley 1581 art. 26). The SIC's list of adequate countries includes "Estados Unidos de América", with no condition attached, in Circular Externa 005 of 10 August 2017. https://normograma.dian.gov.co/dian/compilacion/docs/circular_superindustria_0005_2017.htm (read 2026-11-27)

- The SIC's Circular Única, Título V (version dated 29-09-2022, the newest I could read) keeps the United States on the list, adds Australia and Japan, says transmissions to adequate countries are possible, and requires the responsable to be able to demonstrate effective measures anyway. https://sedeelectronica.sic.gov.co/sites/default/files/normatividad/092022/T%C3%ADtulo%20V%20Versi%C3%B3n%2029-09-2022.pdf (read 2026-11-27)
- Whether a later Título V changed the list: pending verification against sedeelectronica.sic.gov.co (a draft resolution updating the Circular Única was reported by a secondary source).

**RNBD.** Only companies and non-profits with total assets above 100,000 UVT, and public legal entities, must register; natural persons and micro and small companies are excluded (Decreto 090 de 2018). https://www.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=85039 (read 2026-11-27)

- UVT 2026 = COP 52,374 (Resolución DIAN 000238 of 15 December 2025), so the threshold is COP 5,237,400,000 in assets. https://normograma.dian.gov.co/dian/compilacion/docs/resolucion_dian_0238_2025.htm (read 2026-11-27)
- A solo founder's company is below it, but university customers above it must list their encargados and international transmissions in their own RNBD entry and update yearly between 2 January and 31 March. Título V URL above (read 2026-11-27)

**Breach reporting.** 15 business days from detection, for everyone: registered responsables report in the RNBD; responsables not obliged to register, and encargados, report through the SIC's web application (Título V, numeral 2.1 f ii). Título V URL above (read 2026-11-27)

**Penalties.** Fines up to 2,000 monthly minimum wages, suspension up to six months, temporary or definitive closure of sensitive-data operations (Ley 1581 art. 23). Ley 1581 URL (read 2026-11-27)

**AI guidance.** Circular Externa 002 of 21 August 2024 exists and applies to those who build or use AI with personal data: necessity and proportionality test, precaution, risk management, a documented privacy impact study before design when high risk is likely, privacy by design, auditable security measures, and "available online" does not mean public. https://cancilleria.gov.co/normograma/compilacion/docs/circular_superindustria_0002_2024.htm (read 2026-11-27)

**Reform.** The government filed a bill in the Cámara in August 2025 to amend Ley 1581: reach over foreign processors, automated-processing and profiling definitions, consent from age 14, legal bases beyond consent, fines up to 10,000 minimum wages or 5% of operating income. https://www.mincit.gov.co/prensa/noticias/general/actualizar-normas-proteccion-datos-personales (read 2026-11-27). Search results point to bills 274/2025 and 214/2025 Cámara and a re-filed 282/2026 Cámara, but I could not read their status: pending verification against the Congreso/Gaceta del Congreso. Ley 1581 as written is the law today.

## 2. Other regimes buyers will raise

**GDPR.** Colombia is not on the Commission's adequacy list; the United States is, only for organisations in the EU-US Data Privacy Framework; Brazil was added in January 2026. https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en (read 2026-11-27)

- An EU customer therefore needs the 4 June 2021 standard contractual clauses (Decision 2021/914) to send data to a Colombian vendor; the Commission is still preparing clauses for importers directly subject to GDPR. https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/standard-contractual-clauses-scc_en (read 2026-11-27)
- Art. 3(2) (targeting people in the EU), Art. 28 (processor contract) and Art. 27 (EU representative): pending verification against eur-lex.europa.eu, which returned an empty response to automated reading today. LAWYER before the first EU customer.
- DPF status: the General Court upheld it on 3 September 2025; an appeal (C-703/25 P) is pending at the Court of Justice (secondary: law-firm reports). https://www.wilmerhale.com/en/insights/blogs/wilmerhale-privacy-and-cybersecurity-law-blog/20251201-european-court-of-justice-to-review-challenge-to-eu-us-data-privacy-framework (read 2026-11-27, via search summary). Keep SCCs with US sub-processors as the fallback.

**FERPA.** A vendor can be a "school official" if it performs a service the institution would otherwise use employees for, is under the institution's direct control over use and maintenance of education records, and is bound by the redisclosure limits of 34 CFR 99.33(a) (34 CFR 99.31(a)(1)(i)(B)). https://www.govinfo.gov/content/pkg/CFR-2024-title34-vol1/xml/CFR-2024-title34-vol1-sec99-31.xml (read 2026-11-27). US universities write those three conditions into the contract; the typical extra clauses (no secondary use, deletion on termination, breach notice) are an observation, not verified.

**COPPA.** Only relevant under 13: pending verification against ftc.gov. Simplest position: no under-13 users.

**Brazil LGPD.** Not read today: pending verification against gov.br/anpd. **Mexico.** A new LFPDPPP was published on 20 March 2025 and took effect the next day; the Secretaría Anticorrupción y Buen Gobierno replaced INAI as authority (secondary: law-firm notes; text at diputados.gob.mx not read). https://www.diputados.gob.mx/LeyesBiblio/ref/lfpdppp.htm (pending verification, seen in search results 2026-11-27)

**EU AI Act.** Annex III point 3 makes high-risk any AI intended to (a) determine access or admission, (b) evaluate learning outcomes, including when used to steer the learning process, (c) assess the level of education a person will receive, (d) monitor prohibited behaviour during tests, in educational institutions at all levels. https://ai-act-service-desk.ec.europa.eu/en/ai-act/annex-3 (read 2026-11-27)

- An AI tutor that grades or steers learning inside an institution falls under (b) on its face. The Art. 6(3) carve-out for narrow or preparatory tasks, and provider duties (risk management, documentation, logging, human oversight, conformity assessment): pending verification against eur-lex.europa.eu. LAWYER.
- Dates: the AI Omnibus entered into force on 27 July 2026 and moved Annex III high-risk rules to 2 December 2027 (Annex I products: 2 August 2028). https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai (read 2026-11-27)
- Emotion recognition in workplaces and education institutions is prohibited, except for medical or safety reasons, since 2 February 2025 (Art. 5(1)(f)). https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-5 (read 2026-11-27). Do not infer learner emotion from voice.
- Chatbot transparency (tell people they are talking to a machine) applies from August 2026. Same digital-strategy URL (read 2026-11-27)

**Colombia AI policy.** CONPES 4144 was approved on 14 February 2025: a policy with about 106 actions to 2030 and roughly COP 479,000 million, not a binding rule on vendors. https://www.dnp.gov.co/publicaciones/Planeacion/Paginas/conpes-4144-hoja-de-ruta-colombia-inteligencia-artificial-retos-actuales-transformacion-futura.aspx?ID=291 (seen in search results 2026-11-27; pending verification by reading the page). AI bills exist (043/2025 Senado, 025/2026 Cámara per search results); status pending verification against senado.gov.co / camara.gov.co. No AI statute is in force.

**US states.** Illinois BIPA lists "voiceprint" as a biometric identifier without defining it; courts have not drawn a line between a recording and a voiceprint, and the working test is whether the voice data can identify a person (secondary: bar-association and law-firm commentary). https://www.americanbar.org/groups/litigation/resources/newsletters/class-actions-derivative-suits/voiceprints-ai-bipa-new-trends-biometric-privacy-litigation/ (seen in search results 2026-11-27). Statute text: pending verification against ilga.gov (connection refused today). State laws on AI in education: not researched; pending verification.

## 3. AI and infrastructure providers' terms

**Anthropic.**
- "Anthropic may not train models on Customer Content from Services"; the DPA is incorporated by reference; the customer owns outputs and must tell its users that outputs may be inaccurate. https://www.anthropic.com/legal/commercial-terms (read 2026-11-27)
- API inputs and outputs are deleted within 30 days by default; longer for Usage Policy violations (up to 2 years) and where agreed; zero data retention only by agreement. https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data (read 2026-11-27)
- Minors: the commercial terms set no age limit for a customer's end users. Organisations whose API products are used by minors should add age verification, content moderation, monitoring, and educational resources, must comply with child-safety and privacy law and say so publicly, and must disclose that users talk to an AI; Anthropic audits periodically. https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors (read 2026-11-27)
- Trust centre lists SOC 2 Type II, ISO 27001:2022, ISO/IEC 42001:2023, HIPAA; the SOC 2 report is on request, certificates and DPA appear public. https://trust.anthropic.com/ (read 2026-11-27)

**Deepgram.**
- Model Improvement Program: add `mip_opt_out=true` per request; opted-out data is kept only as long as needed to process. Price effect of opting out is not on that page: pending verification against deepgram.com/pricing. https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program (read 2026-11-27)
- SOC 2 Type II, report by email request. https://deepgram.com/data-security (read 2026-11-27). DPAs with SCCs; sub-processor list published. https://deepgram.com/privacy (read 2026-11-27)

**ElevenLabs.** Zero Retention Mode is for Enterprise customers only, covers TTS, STT and agents, and is set with `enable_logging=false`; otherwise history is kept and deletions stay in backups up to 30 days. https://elevenlabs.io/docs/resources/zero-retention-mode (read 2026-11-27). Training use by plan, DPA and certifications: pending verification against elevenlabs.io (trust page returned 404).

**LiveKit Cloud.** SOC 2 Type II; ISO 27001 "in progress"; DPA and public sub-processor list; BAA only on Scale and Enterprise; region pinning; recordings go to the customer's own bucket; reports under NDA at trust.livekit.io. https://livekit.com/security (read 2026-11-27)

**AWS Bedrock.** "your data is not shared with model providers, and is not used to improve the base models"; in scope for ISO, SOC, CSA STAR Level 2. https://aws.amazon.com/bedrock/security-compliance/ (read 2026-11-27). Model providers have no access to the deployment accounts, prompts or completions. https://docs.aws.amazon.com/bedrock/latest/userguide/data-protection.html (read 2026-11-27)

**AWS Amplify.** Listed in scope for AWS SOC reports, as is Bedrock (list updated 24 November 2026). https://aws.amazon.com/compliance/services-in-scope/SOC/ (read 2026-11-27)

**Supabase.** SOC 2 Type 2, ISO 27001, HIPAA; the SOC 2 report and BAA are for Team and Enterprise plans only; DPA at supabase.com/legal/dpa; data stays in the chosen AWS region. https://supabase.com/security (read 2026-11-27)

**What can be inherited.** SOC 2 Type II: Anthropic, Deepgram, LiveKit, AWS, Supabase (Team plan or higher). ISO 27001: Anthropic, AWS, Supabase. The self-run server inherits nothing and will be the weak answer in every questionnaire.

## 4. Security reviews buyers ask for

**HECVAT.** EDUCAUSE's questionnaire for higher-education vendors covering security, privacy, accessibility and compliance; current version 4.1.6; free for vendors; HECVAT 4 added privacy and AI questions. https://www.educause.edu/higher-education-community-vendor-assessment-toolkit (read 2026-11-27). It merged Full, Lite and On-Prem into one file (EDUCAUSE Review, Feb 2025). https://er.educause.edu/articles/2025/2/hecvat-4-better-than-ever (seen in search results 2026-11-27)

**SOC 2.** AICPA criteria: security, availability, processing integrity, confidentiality, privacy. https://www.aicpa-cima.com/topic/audit-assurance/audit-and-assurance-greater-than-soc-2 (read 2026-11-27). Type 1 (design at a date) versus Type 2 (operation over a period): pending verification against aicpa-cima.com.

- Cost, all third-party estimates since Vanta, Drata and Secureframe publish no list prices: platform about USD 7,500-15,000 a year for under 50 staff; auditor about USD 5,000-25,000 for Type 1 and USD 8,000-50,000 for Type 2; first year about USD 15,000-40,000; Type 1 in 6-10 weeks. https://drata.com/learn/soc-2/cost and https://soc2auditors.org/soc-2-audit-cost/ (secondary, seen in search results 2026-11-27)

**Others.**
- CSA STAR Level 1 is a self-submitted CAIQ; Level 2 needs ISO 27001 or SOC 2. https://cloudsecurityalliance.org/star/levels (read 2026-11-27)
- SIG (Shared Assessments) and ISO/IEC 27001:2022: pending verification against sharedassessments.org and iso.org (both blocked automated reading).
- Penetration test for a small web app: about USD 5,000-15,000 (secondary, same SOC 2 cost sources).
- VPAT: ITI's accessibility report, version 2.5Rev (April 2025). https://www.itic.org/policy/accessibility/vpat (read 2026-11-27). US public universities must meet WCAG 2.1 AA by 26 April 2027 (large) or 26 April 2028 (small), also for vendor-run content. https://www.ada.gov/resources/2024-03-08-web-rule/ (read 2026-11-27)
- 1EdTech TrustEd Apps: vetting against an open data-privacy rubric, plus self-assessment rubrics for security, accessibility and generative-AI data. https://www.1edtech.org/program/trustedapps (read 2026-11-27)
- SDPC National Data Privacy Agreement v2.2: standard student-data contract used by 13,000+ school districts; A4L members only (K-12, low priority). https://privacy.a4l.org/national-dpa/ (read 2026-11-27)

**Before SOC 2 is affordable** (observation, common practice): completed HECVAT 4, security whitepaper, sub-processor list, DPA template, incident response plan with the 15-business-day SIC step, one external pen test, the providers' reports from section 3.

**Colombia.** Whether universities and companies ask for ISO 27001 or only a transmission contract: no official source found; observation only. The transmission contract is the legal minimum (section 1); the SIC circular's "auditable" security measures support asking for more.

## 5. SSO expectations

- Federations: eduGAIN lists 84 participant federations; Colombia's COLFIRE is a full participant, with CAFe (Brazil), COFRe (Chile), MINGA (Ecuador) and FENIX (Mexico). https://technical.edugain.org/status (read 2026-11-27). COLFIRE's operating state and how a vendor joins: pending verification against renata.edu.co.
- InCommon (US): a company joins as a sponsored partner, needs a higher-education sponsor, signs the participation agreement, pays fees, and registers SAML metadata. https://incommon.org/federation/federation-join/ (read 2026-11-27). Fee amounts: pending verification against the InCommon fee schedule.
- SAML/OIDC support in Entra ID, Google Workspace and Okta, and SCIM (RFC 7643/7644): not read today; pending verification against learn.microsoft.com, support.google.com, developer.okta.com.
- SSO tax: a third-party list shows SSO gated behind plans costing 15% to several hundred percent more (Slack +72%, Box +200%, Airtable +500%). https://sso.tax/ (read 2026-11-27, third-party list)
- Better Auth: `@better-auth/sso` supports OIDC and SAML 2.0 per organisation with domain verification; self-service onboarding is part of the paid Better Auth Infrastructure. https://www.better-auth.com/docs/plugins/sso (read 2026-11-27). `@better-auth/scim` provides inbound SCIM 2.0 users and groups and needs a database with interactive transactions. https://www.better-auth.com/docs/plugins/scim (read 2026-11-27). Licence: pending verification against the repository.
- WorkOS: USD 125 per SSO connection (1-15), same for Directory Sync; AuthKit free to 1M MAU. https://workos.com/pricing (read 2026-11-27)
- Auth0 B2B: Free includes 1 enterprise connection; Essentials USD 150/month with 3; Professional USD 800/month with 5; extra USD 100/month each. https://auth0.com/pricing (read 2026-11-27)
- Clerk: Pro USD 25/month includes 1 enterprise connection; more at USD 75/month each. https://clerk.com/pricing (read 2026-11-27)
- Stytch: free tier includes 5 SSO or SCIM connections; USD 125 each after. https://stytch.com/pricing (read 2026-11-27)

Decision: staying on Better Auth costs nothing per connection; hosted options cost USD 75-125 per customer per month.

## 6. Payments, payouts and tax

**Stripe.** Colombia is not on Stripe's country list; Brazil and Mexico are the only Latin American entries. https://stripe.com/global (read 2026-11-27)

- Connect cross-border payouts are self-serve only between platforms and accounts in the US, UK, EEA, Canada and Switzerland. https://docs.stripe.com/connect/cross-border-payouts (read 2026-11-27)
- Global Payouts reaches 160+ markets but only for senders in the US and UK. https://docs.stripe.com/global-payouts (read 2026-11-27). Whether Colombia is a recipient market: pending verification against docs.stripe.com/global-payouts/recipient-requirements.
- So Stripe, and paying instructors through it, needs a US (or other supported) entity.

**Merchants of record.**
- Paddle: 5% + USD 0.50; Colombia is not on its unsupported list. https://www.paddle.com/pricing and https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle (read 2026-11-27). Marketplace rule: pending verification against Paddle's acceptable use policy.
- Lemon Squeezy: no new sign-ups; shuts down 31 March 2027; points to Stripe Managed Payments. https://docs.lemonsqueezy.com/help/getting-started/supported-countries (read 2026-11-27). Rule it out.
- Polar: pays out to Colombia; prohibits selling others' products for an upfront payment or revenue share, so no marketplace. https://polar.sh/docs/merchant-of-record/supported-countries and https://polar.sh/docs/merchant-of-record/acceptable-use (read 2026-11-27). Fee: pending verification against polar.sh.
- Creem: Colombia supported for bank payouts with possible restrictions (for example personal accounts only); payout fee USD 7 or 1%. https://docs.creem.io/merchant-of-record/supported-countries (read 2026-11-27)
- Dodo Payments: 4% + USD 0.40, +1.5% international, +0.5% subscriptions. https://dodopayments.com/pricing (read 2026-11-27). Colombian sellers: pending verification against docs.dodopayments.com.
- FastSpring: no published fee; sales-led. https://fastspring.com/pricing/ (read 2026-11-27)
- None of these was confirmed to pay third-party instructors.

**Latin American processors.**
- Mercado Pago has Split de Pagos for marketplace models, available in Colombia. https://www.mercadopago.com.co/developers/es/docs/split-payments/landing (read 2026-11-27). Its fees: pending verification against mercadopago.com.co (403).
- ePayco's pricing now sits under the DaviPay brand: 2.64% + COP 690 + IVA online; payouts to external bank accounts COP 2,400 each; no split product on the page. https://www.davipay.com/tarifas/ (read 2026-11-27)
- Wompi: 2.65% + COP 700 + IVA as quoted on a Bancolombia page; official pricing page returned 403: pending verification against wompi.com.
- PayU, dLocal, Rebill, Kushki: pending verification against each official pricing page.
- Hotmart: charges a percentage plus a fixed fee per sale and handles payments, taxes and payouts to producers, co-producers and affiliates. https://help.hotmart.com/en/article/208307508/what-are-the-fees-charged-by-hotmart- (read 2026-11-27). A Hotmart blog table gives 9.9% + USD 1 for Latin America (seen in search results 2026-11-27).

**Colombian tax** (Estatuto Tributario, official text). https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=6533 (read 2026-11-27) ACCOUNTANT for all of this.
- IVA general rate 19% (art. 468).
- Education is excluded from IVA only when provided by establishments "reconocidos como tales por el Gobierno nacional" (art. 476 num. 5). A software company's courses do not qualify on that text.
- Art. 476 num. 21 excludes "suministro de páginas web, servidores (hosting), computación en la nube (cloud computing)". Whether DIAN treats a SaaS learning platform as cloud computing: pending verification against DIAN conceptos. This decides whether Colombian customers pay 19% on top.
- Exported services are exempt (0%, with refund right) when used exclusively abroad by customers without business in Colombia, per the regulation; keep documents proving the operation (art. 481 c).
- Payments abroad for services, software exploitation, consulting and technical services carry 20% withholding (art. 408). Whether this reaches each US provider invoice paid by card: ACCOUNTANT.
- Companies paying for services withhold at source at rates set by decree (art. 392). Exact rates for software and services: pending verification against DUR 1625 de 2016.
- Invoicing system and electronic documents are defined by DIAN (art. 616-1). Who must invoice electronically and the free DIAN tool: pending verification against micrositios.dian.gov.co/sistema-de-facturacion-electronica.
- Régimen simple: open to natural persons with a business and to companies whose shareholders are natural persons resident in Colombia, with prior-year gross income under 100,000 UVT; the text shows a 12,000 UVT limit for professional, consulting and scientific services (art. 905). Rate bands and the effect of Constitutional Court rulings: pending verification against DIAN.

**US customers.** They ask for Form W-8BEN-E, with which a foreign entity certifies its status for US withholding. https://www.irs.gov/forms-pubs/about-form-w-8-ben-e (read 2026-11-27). Colombia has no income tax treaty with the US. https://www.irs.gov/businesses/international-businesses/united-states-income-tax-treaties-a-to-z (read 2026-11-27). That services performed outside the US are not subject to the 30% withholding: pending verification against irs.gov. ACCOUNTANT.

## 7. Company form

- AWS Activate Founders tier: up to USD 5,000 for self-funded startups founded in the last 10 years; the page does not require incorporation. Portfolio tier up to USD 200,000 needs a provider's Org ID. https://aws.amazon.com/startups/credits (read 2026-11-27). Microsoft and Google programmes: pending verification.
- US buyers' vendor onboarding (tax form, registration, insurance): observation, not verified.
- **Colombian S.A.S.:** renewal of the matrícula mercantil is due by 31 March each year (bogota.gov.co, seen in search results 2026-11-27). Incorporation steps, 2026 fee table, registration tax and time: pending verification against ccb.org.co (403 today).
- **Stripe Atlas:** USD 500 one-time for a Delaware C corp or LLC including the first year's registered agent, then USD 100 a year; founders anywhere; EIN can take several weeks without a US SSN, address and phone. https://stripe.com/atlas (read 2026-11-27)
- **Firstbase:** USD 99 formation plus state fee; registered agent USD 299 a year; tax filing for a single-member LLC with a non-US owner USD 899 a year. https://www.firstbase.io/pricing (read 2026-11-27)
- **doola:** USD 297 a year plus state fees; tax and compliance plan USD 1,999 a year. https://www.doola.com/pricing/ (read 2026-11-27)
- **Delaware:** corporations pay a minimum USD 175 franchise tax plus a USD 50 annual report by 1 March; LLCs pay USD 400 by 1 June (the page read today says 400, not the 300 many guides quote). https://corp.delaware.gov/frtax/ (read 2026-11-27)
- **Foreign-owned single-member LLC:** must file Form 5472 with a pro forma Form 1120, on paper; USD 25,000 penalty for failing to file. https://www.irs.gov/instructions/i5472 (read 2026-11-27)
- US-created companies are exempt from beneficial-ownership reporting, made permanent by a rule effective 14 August 2026. https://www.fincen.gov/boi (read 2026-11-27)
- **Colombian side** (ACCOUNTANT, decisive): a company whose effective place of management is in Colombia, meaning where day-to-day commercial and management decisions are actually taken, is a Colombian company for tax (art. 12-1). A foreign entity controlled by Colombian tax residents and not resident in Colombia is an ECE under the CFC regime (art. 882). Foreign assets must be declared yearly (art. 607). Estatuto Tributario URL above (read 2026-11-27). A US LLC run by one person from Colombia risks being taxed as Colombian anyway.

## 8. Marketplace obligations

- **US DMCA.** To qualify for the section 512 safe harbour a provider that hosts user material must publish agent contact details and register the agent online with the Copyright Office. https://www.copyright.gov/dmca-directory/ (read 2026-11-27). Fee USD 6; expires every three years. https://www.copyright.gov/dmca-directory/faq.html (read 2026-11-27)
- **Colombia.** The official text of Ley 1915 de 2018 has no provision on internet service provider liability or notice and takedown (no occurrence of "proveedores de servicios"); it covers technological protection measures and exceptions. https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=87419 (read 2026-11-27). So there is no statutory safe harbour; the platform's exposure for instructors' infringing uploads rests on general liability rules. LAWYER.
- **Marketplace operator duty.** A platform where third parties offer products must require identifying information from every seller and keep a register with name, ID, physical address and phone, available to buyers who want to claim (Ley 1480, art. 53). https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=44306 (read 2026-11-27)
- **Retracto.** Distance sales carry a 5-business-day withdrawal right with full refund within 30 calendar days. Exception 1: service contracts "cuya prestación haya comenzado con el acuerdo del consumidor" (art. 47). Same URL (read 2026-11-27). A course started with the buyer's recorded agreement fits that exception on its face; a pre-purchased course not yet opened does not. Ley 2439 de 2024 added a paragraph binding all actors, including the bank, to the deadline. Same URL (read 2026-11-27)
- Payment reversal for e-commerce card payments in cases such as fraud or unsolicited operations (art. 51); seller identity and information duties (art. 50). Same URL (read 2026-11-27)
- "Consumidor" is the final recipient, including a company when the purchase is not intrinsically tied to its economic activity (art. 5.3). Same URL (read 2026-11-27). University contracts are negotiated B2B; individual learners are consumers.
- **Instructor terms** (licence grant, IP warranty and indemnity, revenue share, payout threshold, tax forms): not read at a marketplace's official page; pending verification. LAWYER to draft.
- **EU DSA.** Applies to online services operating in the EU, with lighter requirements for micro and small companies; platforms must offer a way to report illegal content and marketplaces must verify seller details. https://digital-strategy.ec.europa.eu/en/policies/digital-services-act (read 2026-11-27). Articles 11, 13, 16 and 19 and the 14-day withdrawal rule: pending verification against eur-lex.europa.eu.

## Checklists

**Before the first paying organisation in Colombia**
1. Política de tratamiento and aviso de privacidad with the art. 13 content.
2. Explicit, separate consent for voice, with a text-only alternative.
3. Transmission-contract template (art. 25) for customers, listing sub-processors and countries.
4. Signed DPAs with every provider; Deepgram opt-out parameter on every request; decision on ElevenLabs without zero retention.
5. Incident plan with the 15-business-day SIC report.
6. Documented privacy impact study for the AI tutor (Circular 002 de 2024).
7. Minors rule: 18+ or guardian consent.
8. Legal entity, electronic invoicing, and an accountant's answer on IVA (cloud-computing exclusion) and withholding.

**Before the first US university**
1. Completed HECVAT 4.1.6 and a security whitepaper.
2. VPAT 2.5 against WCAG 2.1 AA.
3. Contract language for the FERPA school-official conditions.
4. SAML and OIDC SSO working; InCommon sponsor identified.
5. W-8BEN-E (or a US entity); one pen test; providers' SOC 2 reports gathered (Supabase Team plan).
6. No voiceprints; consent wording reviewed for Illinois.

**Before the first EU customer**
1. Lawyer on GDPR scope, Art. 28 DPA, SCCs and an Art. 27 representative.
2. AI Act classification of the tutor and grading features before 2 December 2027; no emotion inference; AI disclosure in the interface.
3. Sub-processor transfer basis (DPF plus SCC fallback); EU region where offered.

**Before paying out to third-party instructors**
1. A payout route that allows marketplaces: Mercado Pago Split in Colombia, or a US entity with Stripe Connect; not Polar, not Lemon Squeezy.
2. Instructor terms drafted by a lawyer; seller register (art. 53).
3. DMCA agent registered (USD 6) and a takedown and repeat-infringer policy.
4. Refund policy matching art. 47; accountant on withholding for instructor payments.

## What I could not verify

- SIC position on voice as biometric data; current Título V after 2022; status of the Ley 1581 reform bills and the AI bills.
- GDPR articles, AI Act Art. 6(3) and provider duties, DSA articles (eur-lex returned empty responses); eCFR was blocked, so FERPA came from govinfo.gov.
- COPPA, LGPD, Mexico's law text, BIPA statute text (ilga.gov refused the connection), US state AI-in-education laws.
- ElevenLabs training policy, DPA and certifications; Deepgram opt-out price effect; Better Auth licence.
- SOC 2 type definitions at AICPA; SIG; ISO 27001 page; all SOC 2 and pen-test prices are third-party estimates.
- InCommon fees; COLFIRE's operating state; Entra, Google and Okta doc pages; SCIM RFCs.
- Official fees for Wompi, Mercado Pago, PayU, dLocal, Rebill, Kushki; Polar fee; Dodo and Paddle marketplace rules and Dodo's Colombia support; Stripe Global Payouts recipients; Stripe Managed Payments terms.
- DIAN: SaaS as cloud computing, electronic invoicing scope, withholding rates, simple-regime rates; US-source rule for services.
- CCB incorporation cost and time for an S.A.S.; Microsoft and Google credit programmes; US university vendor onboarding requirements.
- Marketplace instructor terms; Colombian practice on ISO 27001 requests.
