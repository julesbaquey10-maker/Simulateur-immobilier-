import React, { useState, useMemo } from 'react';

const N_YEARS = 30;

function pmt(rateMonthly, nper, pv) {
  if (rateMonthly === 0) return -pv / nper;
  return (-pv * rateMonthly * Math.pow(1 + rateMonthly, nper)) / (Math.pow(1 + rateMonthly, nper) - 1);
}
function ipmt(rateMonthly, period, nper, pv) {
  const payment = pmt(rateMonthly, nper, pv);
  let balance = pv;
  for (let i = 1; i < period; i++) {
    const interest = balance * rateMonthly;
    const principal = -payment - interest;
    balance -= principal;
  }
  return -(balance * rateMonthly);
}
function ppmt(rateMonthly, period, nper, pv) {
  const payment = pmt(rateMonthly, nper, pv);
  const interest = ipmt(rateMonthly, period, nper, pv);
  return payment - interest;
}
function buildAmortTable(capital, tauxAnnuel, dureeAnnees, tauxAssurance) {
  const tauxMensuel = tauxAnnuel / 12;
  const dureeMois = dureeAnnees * 12;
  const mensualiteHorsAssurance = -pmt(tauxMensuel, dureeMois, capital);
  const assuranceMensuelle = (capital * tauxAssurance) / 12;
  const table = [];
  let capitalDebut = capital;
  for (let an = 1; an <= N_YEARS; an++) {
    if (an > dureeAnnees) {
      table.push({ annee: an, capitalDebut: 0, interets: 0, capitalAmorti: 0, assurance: 0, mensualites: 0, totalVerse: 0, capitalFin: 0 });
      continue;
    }
    let interetsAnnee = 0;
    let capitalAmortiAnnee = 0;
    const mStart = (an - 1) * 12 + 1;
    const mEnd = an * 12;
    for (let m = mStart; m <= mEnd; m++) {
      interetsAnnee += ipmt(tauxMensuel, m, dureeMois, capital);
      capitalAmortiAnnee += ppmt(tauxMensuel, m, dureeMois, capital);
    }
    interetsAnnee = -interetsAnnee;
    capitalAmortiAnnee = -capitalAmortiAnnee;
    const assuranceAnnee = assuranceMensuelle * 12;
    const mensualitesAnnee = interetsAnnee + capitalAmortiAnnee;
    const totalVerse = mensualitesAnnee + assuranceAnnee;
    const capitalFin = Math.max(capitalDebut - capitalAmortiAnnee, 0);
    table.push({ annee: an, capitalDebut, interets: interetsAnnee, capitalAmorti: capitalAmortiAnnee, assurance: assuranceAnnee, mensualites: mensualitesAnnee, totalVerse, capitalFin });
    capitalDebut = capitalFin;
  }
  return { table, mensualiteHorsAssurance, assuranceMensuelle, mensualiteTotale: mensualiteHorsAssurance + assuranceMensuelle };
}
function irr(cashflows, guess = 0.05) {
  let rate = guess;
  for (let iter = 0; iter < 200; iter++) {
    let npv = 0, dnpv = 0;
    for (let t = 0; t < cashflows.length; t++) {
      npv += cashflows[t] / Math.pow(1 + rate, t);
      dnpv -= (t * cashflows[t]) / Math.pow(1 + rate, t + 1);
    }
    if (Math.abs(dnpv) < 1e-12) break;
    const newRate = rate - npv / dnpv;
    if (!isFinite(newRate)) break;
    if (Math.abs(newRate - rate) < 1e-9) { rate = newRate; break; }
    rate = newRate;
  }
  return rate;
}

function computeAll(p) {
  const prixBien = p.surface * p.prixM2;
  const fraisNotaire = prixBien * p.fraisNotairePct;
  const travaux = p.travauxOui ? p.travauxMontant : 0;
  const mobilier = p.typeBien === 'Meublée' ? p.meubleMontant : 0;
  const fraisDossier = p.fraisDossier;
  const fraisCreationSci = (p.structure === 'SCI a l IR' || p.structure === 'SCI a l IS') ? p.fraisCreationSci : 0;
  const coutTotalAvantGarantie = prixBien + fraisNotaire + travaux + mobilier + fraisDossier + fraisCreationSci;
  const apport = coutTotalAvantGarantie * p.apportPct;
  const financementAvantGarantie = coutTotalAvantGarantie - apport;
  const fraisGarantie = financementAvantGarantie * p.fraisGarantiePct;
  const montantEmprunt = financementAvantGarantie + fraisGarantie;
  const coutTotalFinal = coutTotalAvantGarantie + fraisGarantie;
  const amort = buildAmortTable(montantEmprunt, p.tauxEmprunt, p.dureeEmprunt, p.tauxAssurance);
  const loyerMensuelNu = p.surface * p.loyerM2Nu;
  const loyerMensuelRetenu = p.typeBien === 'Meublée' ? loyerMensuelNu * (1 + p.majoMeuble) : loyerMensuelNu;
  const loyerAnnuelBrutY1 = loyerMensuelRetenu * 12;
  const years = [];
  let loyerBrutPrec = null;
  for (let i = 0; i < N_YEARS; i++) {
    const loyerBrut = i === 0 ? loyerAnnuelBrutY1 : loyerBrutPrec * (1 + p.irl);
    loyerBrutPrec = loyerBrut;
    years.push({ loyerBrut });
  }
  const chargesKeys = [['taxeFonciere', p.taxeFonciere], ['chargesCopro', p.chargesCopro], ['assurancePno', p.assurancePno], ['entretien', p.entretien], ['comptable', p.comptable], ['cfe', p.cfe], ['autresCharges', p.autresCharges]];
  for (let i = 0; i < N_YEARS; i++) {
    let total = 0;
    for (const [key, base] of chargesKeys) {
      const val = i === 0 ? base : years[i - 1][key] * (1 + p.indexationCharges);
      years[i][key] = val;
      total += val;
    }
    years[i].totalChargesCourantes = total;
  }
  for (let i = 0; i < N_YEARS; i++) {
    years[i].vacanceMontant = -years[i].loyerBrut * p.vacance;
    years[i].loyerNetVacance = years[i].loyerBrut + years[i].vacanceMontant;
  }
  for (let i = 0; i < N_YEARS; i++) {
    const fraisGestion = p.agence ? years[i].loyerNetVacance * p.agencePct : 0;
    const fraisRelocation = p.agence ? (years[i].loyerBrut / 12) * p.agenceRelocation / p.freqReloc : 0;
    years[i].fraisGestion = fraisGestion;
    years[i].fraisRelocation = fraisRelocation;
    years[i].totalFraisAgence = fraisGestion + fraisRelocation;
  }
  const baseAmortConstruction = (prixBien * (1 - p.pctTerrain)) + fraisNotaire + travaux;
  const amortConstructionAnnuel = baseAmortConstruction / p.dureeAmortConstruction;
  const amortMobilierAnnuel = p.typeBien === 'Meublée' ? mobilier / p.meubleDuree : 0;
  for (let i = 0; i < N_YEARS; i++) {
    const annee = i + 1;
    const dotConstruction = annee <= p.dureeAmortConstruction ? amortConstructionAnnuel : 0;
    const dotMobilier = annee <= p.meubleDuree ? amortMobilierAnnuel : 0;
    years[i].dotationAmort = dotConstruction + dotMobilier;
  }
  for (let i = 0; i < N_YEARS; i++) {
    years[i].loyersEncaisses = years[i].loyerNetVacance;
    years[i].chargesDeductiblesHorsInt = -(years[i].totalChargesCourantes + years[i].totalFraisAgence);
    years[i].interetsEmprunt = -amort.table[i].interets;
  }
  for (let i = 0; i < N_YEARS; i++) {
    const resultatFoncier = years[i].loyersEncaisses + years[i].chargesDeductiblesHorsInt + years[i].interetsEmprunt;
    const deficitImputable = resultatFoncier < 0 ? -Math.min(-resultatFoncier, 10700) : 0;
    const baseImposable = Math.max(resultatFoncier, 0);
    const impotIr = baseImposable * p.tmi;
    const prelevSociaux = baseImposable * p.prelevSociaux;
    const economieDeficit = -deficitImputable * p.tmi;
    years[i].r1 = { resultatFoncier, deficitImputable, baseImposable, impotIr, prelevSociaux, economieDeficit, impotTotal: impotIr + prelevSociaux + economieDeficit };
  }
  let amortReportCumule = 0;
  for (let i = 0; i < N_YEARS; i++) {
    const resultatAvantAmort = years[i].loyersEncaisses + years[i].chargesDeductiblesHorsInt + years[i].interetsEmprunt;
    const amortDisponible = years[i].dotationAmort;
    const amortUtilise = resultatAvantAmort > 0 ? Math.min(resultatAvantAmort, amortDisponible) : 0;
    amortReportCumule = amortReportCumule + amortDisponible - amortUtilise;
    const baseImposable = Math.max(resultatAvantAmort - amortUtilise, 0);
    const impotIr = baseImposable * p.tmi;
    const prelevSociaux = baseImposable * p.prelevSociaux;
    years[i].r2 = { resultatAvantAmort, amortDisponible, amortUtilise, amortReportCumule, baseImposable, impotIr, prelevSociaux, impotTotal: impotIr + prelevSociaux };
  }
  for (let i = 0; i < N_YEARS; i++) {
    const resultatFoncier = years[i].loyersEncaisses + years[i].chargesDeductiblesHorsInt + years[i].interetsEmprunt;
    const deficitImputable = resultatFoncier < 0 ? -Math.min(-resultatFoncier, 10700) : 0;
    const baseImposable = Math.max(resultatFoncier, 0);
    const impotIr = baseImposable * p.tmi;
    const prelevSociaux = baseImposable * p.prelevSociaux;
    const economieDeficit = -deficitImputable * p.tmi;
    years[i].r3 = { resultatFoncier, deficitImputable, baseImposable, impotIr, prelevSociaux, economieDeficit, impotTotal: impotIr + prelevSociaux + economieDeficit };
  }
  let stockDeficit = 0;
  for (let i = 0; i < N_YEARS; i++) {
    const resultatAvantAmort = years[i].loyersEncaisses + years[i].chargesDeductiblesHorsInt + years[i].interetsEmprunt;
    const amortIS = years[i].dotationAmort;
    const resultatFiscalAvantReport = resultatAvantAmort - amortIS;
    const stockDebut = stockDeficit;
    const beneficeBrut = Math.max(resultatFiscalAvantReport, 0);
    const deficitUtilise = Math.min(beneficeBrut, stockDebut);
    const beneficeImposable = beneficeBrut - deficitUtilise;
    const deficitCree = Math.max(-resultatFiscalAvantReport, 0);
    stockDeficit = stockDebut - deficitUtilise + deficitCree;
    const isReduit = Math.min(beneficeImposable, p.isSeuil) * p.isTauxReduit;
    const isNormal = Math.max(beneficeImposable - p.isSeuil, 0) * p.isTauxNormal;
    const isTotal = isReduit + isNormal;
    const resultatNetApresIs = Math.max(beneficeImposable - isTotal, 0);
    const dividendes = resultatNetApresIs * p.tauxDistribution;
    const pfu = dividendes * p.tauxPfu;
    years[i].r4 = { resultatAvantAmort, amortIS, resultatFiscalAvantReport, stockDeficitDebut: stockDebut, beneficeImposable, isReduit, isNormal, isTotal, resultatNetApresIs, dividendes, pfu, impotTotal: isTotal + pfu };
  }
  const regimeKey = { 'Nom propre (nu - foncier reel)': 'r1', 'LMNP (reel)': 'r2', 'SCI a l IR': 'r3', 'SCI a l IS': 'r4' }[p.structure];
  for (let i = 0; i < N_YEARS; i++) years[i].impotActif = years[i][regimeKey].impotTotal;
  for (let i = 0; i < N_YEARS; i++) {
    const loyers = years[i].loyersEncaisses;
    const charges = -(years[i].totalChargesCourantes + years[i].totalFraisAgence);
    const mensualiteEmprunt = -amort.table[i].totalVerse;
    const impot = -years[i].impotActif;
    years[i].cfLoyers = loyers;
    years[i].cfCharges = charges;
    years[i].cfMensualite = mensualiteEmprunt;
    years[i].cfImpot = impot;
    years[i].cfAnnuel = loyers + charges + mensualiteEmprunt + impot;
  }
  let cfCumule = 0;
  for (let i = 0; i < N_YEARS; i++) { cfCumule += years[i].cfAnnuel; years[i].cfCumule = cfCumule; }
  for (let i = 0; i < N_YEARS; i++) {
    years[i].rentabBrute = years[i].loyerBrut / prixBien;
    years[i].rentabNette = (years[i].cfLoyers + years[i].cfCharges) / prixBien;
    years[i].rentabNetteNette = (years[i].cfLoyers + years[i].cfCharges + years[i].cfImpot) / prixBien;
    years[i].cashOnCash = apport > 0 ? years[i].cfAnnuel / apport : 0;
  }
  const dureeDetention = p.dureeEmprunt;
  const prixVente = prixBien * Math.pow(1 + p.revaloAnnuelle, dureeDetention);
  const fraisAgenceVente = prixVente * p.fraisAgenceVentePct;
  const prixVenteNet = prixVente - fraisAgenceVente;
  const capitalRestantDu = dureeDetention <= N_YEARS ? Math.max(amort.table[dureeDetention - 1].capitalFin, 0) : 0;
  const majoNotairePv = prixBien * p.forfaitNotairePv;
  const majoTravauxPv = dureeDetention > 5 ? prixBien * p.forfaitTravauxPv : travaux;
  let reintegrationAmortLmnp = 0;
  if (p.structure === 'LMNP (reel)') {
    let cumul = 0;
    for (let i = 0; i < Math.min(dureeDetention, N_YEARS); i++) cumul += years[i].dotationAmort;
    reintegrationAmortLmnp = -cumul;
  }
  const prixAcquisitionMajore = prixBien + majoNotairePv + majoTravauxPv + reintegrationAmortLmnp;
  const pvBrute = Math.max(prixVenteNet - prixAcquisitionMajore, 0);
  function abattIrPct(duree) { if (duree <= 5) return 0; if (duree <= 21) return (duree - 5) * 0.06; return 1; }
  function abattPsPct(duree) { if (duree <= 5) return 0; if (duree <= 21) return (duree - 5) * 0.0165; if (duree <= 22) return 16 * 0.0165 + 0.016; if (duree <= 30) return 16 * 0.0165 + 0.016 + (duree - 22) * 0.09; return 1; }
  const abattIr = abattIrPct(dureeDetention);
  const abattPs = abattPsPct(dureeDetention);
  const pvImposableIr = pvBrute * (1 - abattIr);
  const pvImposablePs = pvBrute * (1 - abattPs);
  const impotIrPv = pvImposableIr * 0.19;
  const psPv = pvImposablePs * p.prelevSociaux;
  function surtaxe(pvImp) { if (pvImp <= 50000) return 0; if (pvImp <= 100000) return pvImp * 0.02; if (pvImp <= 150000) return pvImp * 0.03; if (pvImp <= 200000) return pvImp * 0.04; if (pvImp <= 250000) return pvImp * 0.05; return pvImp * 0.06; }
  const surtaxePv = surtaxe(pvImposableIr);
  const impotPvParticuliers = impotIrPv + psPv + surtaxePv;
  let cumulAmortVnc = 0;
  for (let i = 0; i < Math.min(dureeDetention, N_YEARS); i++) cumulAmortVnc += years[i].dotationAmort;
  const valeurNetteComptable = prixBien + majoNotairePv + travaux - cumulAmortVnc;
  const pvProfessionnelle = Math.max(prixVenteNet - valeurNetteComptable, 0);
  let stockDispo = 0;
  for (let i = 0; i < Math.min(dureeDetention, N_YEARS); i++) {
    const rfar = years[i].r4.resultatFiscalAvantReport;
    const beneficeBrut = Math.max(rfar, 0);
    const deficitUtilise = Math.min(beneficeBrut, stockDispo);
    const deficitCree = Math.max(-rfar, 0);
    stockDispo = stockDispo - deficitUtilise + deficitCree;
  }
  const beneficeImposablePv = Math.max(pvProfessionnelle - stockDispo, 0);
  const isPvReduit = Math.min(beneficeImposablePv, p.isSeuil) * p.isTauxReduit;
  const isPvNormal = Math.max(beneficeImposablePv - p.isSeuil, 0) * p.isTauxNormal;
  const isTotalPv = isPvReduit + isPvNormal;
  const resultatNetPvApresIs = Math.max(pvProfessionnelle - isTotalPv, 0);
  const pfuPv = resultatNetPvApresIs * p.tauxDistribution * p.tauxPfu;
  const impotPvSciIs = isTotalPv + pfuPv;
  const impotPvActif = p.structure === 'SCI a l IS' ? impotPvSciIs : impotPvParticuliers;
  const netVendeur = prixVenteNet - capitalRestantDu - impotPvActif;
  const fluxTri = [-apport];
  for (let i = 0; i < dureeDetention; i++) {
    let flux = years[i].cfAnnuel;
    if (i + 1 === dureeDetention) flux += netVendeur;
    fluxTri.push(flux);
  }
  const tri = irr(fluxTri);
  const cfCumuleSurDuree = years[dureeDetention - 1].cfCumule;
  const gainTotal = cfCumuleSurDuree + netVendeur - apport;
  return {
    acquisition: { prixBien, fraisNotaire, travaux, mobilier, fraisDossier, fraisCreationSci, coutTotalAvantGarantie, apport, financementAvantGarantie, fraisGarantie, montantEmprunt, coutTotalFinal },
    emprunt: amort, years,
    revente: { dureeDetention, prixVente, fraisAgenceVente, prixVenteNet, capitalRestantDu, prixAcquisitionMajore, majoNotairePv, majoTravauxPv, reintegrationAmortLmnp, pvBrute, abattIr, abattPs, pvImposableIr, pvImposablePs, impotIrPv, psPv, surtaxePv, impotPvParticuliers, valeurNetteComptable, pvProfessionnelle, stockDispo, beneficeImposablePv, isPvReduit, isPvNormal, isTotalPv, resultatNetPvApresIs, pfuPv, impotPvSciIs, impotPvActif, netVendeur },
    tri, gainTotal, cfCumuleSurDuree, fluxTri,
  };
}

const DEFAULT_PARAMS = {
  ville: 'Paris', surface: 50, prixM2: 9000, typeBien: 'Nue', travauxOui: false, travauxMontant: 0,
  meubleMontant: 6000, meubleDuree: 7,
  apportPct: 0.20, tauxEmprunt: 0.035, dureeEmprunt: 20, tauxAssurance: 0.0036, fraisDossier: 1000, fraisGarantiePct: 0.013,
  fraisNotairePct: 0.075,
  loyerM2Nu: 28, majoMeuble: 0.15, chargesLoc: 0, vacance: 0.05, irl: 0.02,
  agence: false, agencePct: 0.07, agenceRelocation: 1.0, freqReloc: 3,
  taxeFonciere: 900, indexationCharges: 0.02,
  chargesCopro: 600, assurancePno: 150, entretien: 300, comptable: 0, cfe: 0, autresCharges: 0,
  structure: 'Nom propre (nu - foncier reel)', tmi: 0.30, prelevSociaux: 0.186,
  isTauxReduit: 0.15, isSeuil: 42500, isTauxNormal: 0.25,
  revaloAnnuelle: 0.015, fraisAgenceVentePct: 0.04, forfaitTravauxPv: 0.15, forfaitNotairePv: 0.075,
  fraisCreationSci: 800,
  tauxDistribution: 1.0, tauxPfu: 0.314,
  pctTerrain: 0.15, dureeAmortConstruction: 30,
};

const fmtEur = (v) => {
  if (v === null || v === undefined || isNaN(v)) return '—';
  const r = Math.round(v);
  return (r < 0 ? '−' : '') + Math.abs(r).toLocaleString('fr-FR') + ' €';
};
const fmtEurSigned = (v) => {
  if (v === null || v === undefined || isNaN(v)) return '—';
  const r = Math.round(v);
  return (r >= 0 ? '+' : '−') + Math.abs(r).toLocaleString('fr-FR') + ' €';
};
const fmtPct = (v, decimals = 1) => {
  if (v === null || v === undefined || isNaN(v)) return '—';
  return (v * 100).toFixed(decimals).replace('.', ',') + ' %';
};
const fmtNum = (v, decimals = 0) => {
  if (v === null || v === undefined || isNaN(v)) return '—';
  return v.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};


const COLORS = {
  paper: '#FAF8F3',
  paperRaised: '#FFFFFF',
  ink: '#1C1B19',
  inkSoft: '#5C584F',
  inkFaint: '#9A958A',
  navy: '#1F3A5F',
  navySoft: '#2C5079',
  navyPale: '#E8EEF4',
  green: '#3D6B4F',
  greenPale: '#E6EFE7',
  terracotta: '#A8472E',
  terracottaPale: '#F5E6E1',
  line: '#E3DFD4',
  lineSoft: '#EDEAE1',
  gold: '#9C7A3C',
  goldPale: '#F1E9D6',
};

const FONT_SERIF = "'Source Serif 4', 'Iowan Old Style', Georgia, serif";
const FONT_SANS = "'Source Sans 3', 'Inter', system-ui, sans-serif";
const FONT_MONO = "'IBM Plex Mono', 'SF Mono', monospace";

function GoogleFontsLoader() {
  return (
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,500;8..60,600&family=Source+Sans+3:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap"
    />
  );
}

function Field({ label, hint, children }) {
  return (
    <div style={{ marginBottom: 22 }}>
      <label style={{ display: 'block', fontSize: 13, fontWeight: 500, color: COLORS.inkSoft, marginBottom: 7, letterSpacing: '0.01em' }}>
        {label}
      </label>
      {children}
      {hint && <p style={{ fontSize: 12, color: COLORS.inkFaint, marginTop: 6, marginBottom: 0, lineHeight: 1.5, fontStyle: 'italic' }}>{hint}</p>}
    </div>
  );
}

const inputBaseStyle = {
  width: '100%',
  fontFamily: FONT_SANS,
  fontSize: 15,
  padding: '10px 12px',
  border: `1px solid ${COLORS.line}`,
  borderRadius: 4,
  background: COLORS.paperRaised,
  color: COLORS.ink,
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 0.15s',
};

function NumberInput({ value, onChange, suffix, step = 1, min, max, ...rest }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <input
        type="number"
        value={value}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value === '' ? 0 : parseFloat(e.target.value))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          ...inputBaseStyle,
          borderColor: focused ? COLORS.navy : COLORS.line,
          paddingRight: suffix ? 40 : 12,
        }}
        {...rest}
      />
      {suffix && (
        <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: COLORS.inkFaint }}>
          {suffix}
        </span>
      )}
    </div>
  );
}

function TextInput({ value, onChange, ...rest }) {
  const [focused, setFocused] = useState(false);
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{ ...inputBaseStyle, borderColor: focused ? COLORS.navy : COLORS.line }}
      {...rest}
    />
  );
}

function Select({ value, onChange, options, ...rest }) {
  const [focused, setFocused] = useState(false);
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{ ...inputBaseStyle, borderColor: focused ? COLORS.navy : COLORS.line, cursor: 'pointer', appearance: 'none', backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%235C584F' stroke-width='1.5' fill='none'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 12px center' }}
      {...rest}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

function ToggleGroup({ value, onChange, options }) {
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            style={{
              flex: 1,
              padding: '10px 14px',
              fontSize: 14,
              fontFamily: FONT_SANS,
              fontWeight: 500,
              border: `1px solid ${active ? COLORS.navy : COLORS.line}`,
              borderRadius: 4,
              background: active ? COLORS.navy : COLORS.paperRaised,
              color: active ? '#FFF' : COLORS.inkSoft,
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function SectionTitle({ children, eyebrow }) {
  return (
    <div style={{ marginBottom: 24 }}>
      {eyebrow && (
        <div style={{ fontSize: 12, fontWeight: 500, color: COLORS.gold, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
          {eyebrow}
        </div>
      )}
      <h2 style={{ fontFamily: FONT_SERIF, fontSize: 24, fontWeight: 500, color: COLORS.ink, margin: 0 }}>
        {children}
      </h2>
    </div>
  );
}

function Stat({ label, value, tone = 'neutral', size = 'md' }) {
  const toneColor = tone === 'positive' ? COLORS.green : tone === 'negative' ? COLORS.terracotta : COLORS.ink;
  return (
    <div>
      <div style={{ fontSize: 12, color: COLORS.inkFaint, marginBottom: 4, fontWeight: 500 }}>{label}</div>
      <div style={{
        fontFamily: FONT_SERIF,
        fontSize: size === 'lg' ? 30 : size === 'sm' ? 18 : 22,
        fontWeight: 500,
        color: toneColor,
        fontVariantNumeric: 'tabular-nums',
      }}>
        {value}
      </div>
    </div>
  );
}


const STEPS = [
  { key: 'bien', label: 'Le bien' },
  { key: 'financement', label: 'Financement' },
  { key: 'location', label: 'Location' },
  { key: 'charges', label: 'Charges' },
  { key: 'fiscalite', label: 'Fiscalité' },
  { key: 'revente', label: 'Revente' },
];

function StepNav({ current, onSelect }) {
  return (
    <div style={{ display: 'flex', borderBottom: `1px solid ${COLORS.line}`, marginBottom: 32, overflowX: 'auto' }}>
      {STEPS.map((s, i) => {
        const active = i === current;
        const done = i < current;
        return (
          <button
            key={s.key}
            onClick={() => onSelect(i)}
            style={{
              flex: '0 0 auto',
              padding: '14px 20px 12px',
              background: 'none',
              border: 'none',
              borderBottom: active ? `2px solid ${COLORS.navy}` : '2px solid transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{
              width: 20, height: 20, borderRadius: '50%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontFamily: FONT_MONO, fontWeight: 500,
              background: active ? COLORS.navy : done ? COLORS.navyPale : 'transparent',
              color: active ? '#FFF' : done ? COLORS.navy : COLORS.inkFaint,
              border: active || done ? 'none' : `1px solid ${COLORS.line}`,
            }}>
              {i + 1}
            </span>
            <span style={{ fontSize: 14, fontWeight: active ? 600 : 500, color: active ? COLORS.ink : COLORS.inkSoft, fontFamily: FONT_SANS }}>
              {s.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function StepBien({ p, set }) {
  return (
    <div>
      <SectionTitle eyebrow="Étape 1 / 6">Le bien</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <Field label="Ville / commune">
          <TextInput value={p.ville} onChange={(v) => set('ville', v)} />
        </Field>
        <Field label="Surface" hint="Surface habitable en m²">
          <NumberInput value={p.surface} onChange={(v) => set('surface', v)} suffix="m²" />
        </Field>
        <Field label="Prix au m²" hint="Prix de marché dans la ville visée">
          <NumberInput value={p.prixM2} onChange={(v) => set('prixM2', v)} suffix="€/m²" step={50} />
        </Field>
        <Field label="Type de location">
          <ToggleGroup value={p.typeBien} onChange={(v) => set('typeBien', v)} options={[{ value: 'Nue', label: 'Nue' }, { value: 'Meublée', label: 'Meublée' }]} />
        </Field>
      </div>

      {p.typeBien === 'Meublée' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginTop: 4, padding: 18, background: COLORS.navyPale, borderRadius: 6 }}>
          <Field label="Coût du mobilier" hint="Mobilier et équipement nécessaires">
            <NumberInput value={p.meubleMontant} onChange={(v) => set('meubleMontant', v)} suffix="€" step={100} />
          </Field>
          <Field label="Durée d'amortissement" hint="Usage courant : 5 à 10 ans">
            <NumberInput value={p.meubleDuree} onChange={(v) => set('meubleDuree', v)} suffix="ans" />
          </Field>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20, marginTop: 4 }}>
        <Field label="Travaux à prévoir ?">
          <ToggleGroup value={p.travauxOui} onChange={(v) => set('travauxOui', v)} options={[{ value: false, label: 'Non' }, { value: true, label: 'Oui' }]} />
        </Field>
        {p.travauxOui && (
          <div style={{ gridColumn: 'span 2' }}>
            <Field label="Montant des travaux">
              <NumberInput value={p.travauxMontant} onChange={(v) => set('travauxMontant', v)} suffix="€" step={500} />
            </Field>
          </div>
        )}
      </div>

      <Field label="Frais de notaire" hint="Ancien : ~7-8 % ; Neuf : ~2-3 %">
        <NumberInput value={p.fraisNotairePct * 100} onChange={(v) => set('fraisNotairePct', v / 100)} suffix="%" step={0.1} />
      </Field>
    </div>
  );
}

function StepFinancement({ p, set }) {
  return (
    <div>
      <SectionTitle eyebrow="Étape 2 / 6">Financement</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <Field label="Apport personnel" hint="% du coût total du projet">
          <NumberInput value={p.apportPct * 100} onChange={(v) => set('apportPct', v / 100)} suffix="%" step={1} />
        </Field>
        <Field label="Durée de l'emprunt">
          <NumberInput value={p.dureeEmprunt} onChange={(v) => set('dureeEmprunt', v)} suffix="ans" />
        </Field>
        <Field label="Taux d'intérêt annuel">
          <NumberInput value={p.tauxEmprunt * 100} onChange={(v) => set('tauxEmprunt', v / 100)} suffix="%" step={0.05} />
        </Field>
        <Field label="Taux assurance emprunteur" hint="% du capital initial, par an">
          <NumberInput value={p.tauxAssurance * 100} onChange={(v) => set('tauxAssurance', v / 100)} suffix="%" step={0.01} />
        </Field>
        <Field label="Frais de dossier bancaire">
          <NumberInput value={p.fraisDossier} onChange={(v) => set('fraisDossier', v)} suffix="€" step={50} />
        </Field>
        <Field label="Frais de garantie / caution" hint="% du capital emprunté">
          <NumberInput value={p.fraisGarantiePct * 100} onChange={(v) => set('fraisGarantiePct', v / 100)} suffix="%" step={0.1} />
        </Field>
      </div>
    </div>
  );
}

function StepLocation({ p, set }) {
  return (
    <div>
      <SectionTitle eyebrow="Étape 3 / 6">Location</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <Field label="Loyer mensuel nu" hint="€/m², hors charges">
          <NumberInput value={p.loyerM2Nu} onChange={(v) => set('loyerM2Nu', v)} suffix="€/m²" step={0.5} />
        </Field>
        {p.typeBien === 'Meublée' && (
          <Field label="Majoration si meublé" hint="vs un loyer nu équivalent">
            <NumberInput value={p.majoMeuble * 100} onChange={(v) => set('majoMeuble', v / 100)} suffix="%" step={1} />
          </Field>
        )}
        <Field label="Taux de vacance locative" hint="Part de l'année sans locataire">
          <NumberInput value={p.vacance * 100} onChange={(v) => set('vacance', v / 100)} suffix="%" step={1} />
        </Field>
        <Field label="Indexation annuelle des loyers" hint="IRL estimé">
          <NumberInput value={p.irl * 100} onChange={(v) => set('irl', v / 100)} suffix="%" step={0.1} />
        </Field>
      </div>

      <Field label="Recours à une agence de gestion locative ?">
        <ToggleGroup value={p.agence} onChange={(v) => set('agence', v)} options={[{ value: false, label: 'Non' }, { value: true, label: 'Oui' }]} />
      </Field>

      {p.agence && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20, padding: 18, background: COLORS.navyPale, borderRadius: 6 }}>
          <Field label="Frais de gestion" hint="% des loyers encaissés">
            <NumberInput value={p.agencePct * 100} onChange={(v) => set('agencePct', v / 100)} suffix="%" step={0.5} />
          </Field>
          <Field label="Frais de relocation" hint="en mois de loyer">
            <NumberInput value={p.agenceRelocation} onChange={(v) => set('agenceRelocation', v)} suffix="mois" step={0.5} />
          </Field>
          <Field label="Fréquence de relocation" hint="années entre 2 locataires">
            <NumberInput value={p.freqReloc} onChange={(v) => set('freqReloc', v)} suffix="ans" />
          </Field>
        </div>
      )}
    </div>
  );
}

function StepCharges({ p, set }) {
  return (
    <div>
      <SectionTitle eyebrow="Étape 4 / 6">Charges</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <Field label="Taxe foncière" hint="Annuelle">
          <NumberInput value={p.taxeFonciere} onChange={(v) => set('taxeFonciere', v)} suffix="€/an" step={50} />
        </Field>
        <Field label="Indexation annuelle" hint="Taxe foncière + charges (inflation)">
          <NumberInput value={p.indexationCharges * 100} onChange={(v) => set('indexationCharges', v / 100)} suffix="%" step={0.1} />
        </Field>
        <Field label="Charges de copropriété" hint="Non récupérables">
          <NumberInput value={p.chargesCopro} onChange={(v) => set('chargesCopro', v)} suffix="€/an" step={50} />
        </Field>
        <Field label="Assurance PNO" hint="Propriétaire non occupant">
          <NumberInput value={p.assurancePno} onChange={(v) => set('assurancePno', v)} suffix="€/an" step={10} />
        </Field>
        <Field label="Entretien / réparations" hint="Provision annuelle">
          <NumberInput value={p.entretien} onChange={(v) => set('entretien', v)} suffix="€/an" step={50} />
        </Field>
        <Field label="Frais comptable" hint="Pertinent pour SCI à l'IS, LMNP, SCI à l'IR">
          <NumberInput value={p.comptable} onChange={(v) => set('comptable', v)} suffix="€/an" step={50} />
        </Field>
        <Field label="CFE" hint="Cotisation foncière des entreprises (LMNP)">
          <NumberInput value={p.cfe} onChange={(v) => set('cfe', v)} suffix="€/an" step={50} />
        </Field>
        <Field label="Autres charges">
          <NumberInput value={p.autresCharges} onChange={(v) => set('autresCharges', v)} suffix="€/an" step={50} />
        </Field>
      </div>
    </div>
  );
}

const STRUCTURES = [
  { value: 'Nom propre (nu - foncier reel)', label: 'Nom propre — foncier réel' },
  { value: 'LMNP (reel)', label: 'LMNP — régime réel' },
  { value: 'SCI a l IR', label: "SCI à l'IR" },
  { value: 'SCI a l IS', label: "SCI à l'IS" },
];
const TMI_OPTIONS = [0, 0.11, 0.30, 0.41, 0.45].map((v) => ({ value: v, label: fmtPct(v, 0) }));

function StepFiscalite({ p, set }) {
  return (
    <div>
      <SectionTitle eyebrow="Étape 5 / 6">Fiscalité</SectionTitle>
      <Field label="Structure juridique retenue">
        <Select value={p.structure} onChange={(v) => set('structure', v)} options={STRUCTURES} />
      </Field>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <Field label="Taux marginal d'imposition (TMI)" hint="Barème IR 2026, par part">
          <Select value={p.tmi} onChange={(v) => set('tmi', parseFloat(v))} options={TMI_OPTIONS} />
        </Field>
        <Field label="Taux de prélèvements sociaux">
          <NumberInput value={p.prelevSociaux * 100} onChange={(v) => set('prelevSociaux', v / 100)} suffix="%" step={0.1} />
        </Field>
      </div>

      {p.structure === 'SCI a l IS' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20, padding: 18, background: COLORS.navyPale, borderRadius: 6, marginBottom: 22 }}>
          <Field label="Taux IS réduit" hint="Sur les premiers 42 500 €">
            <NumberInput value={p.isTauxReduit * 100} onChange={(v) => set('isTauxReduit', v / 100)} suffix="%" />
          </Field>
          <Field label="Taux IS normal" hint="Au-delà du seuil">
            <NumberInput value={p.isTauxNormal * 100} onChange={(v) => set('isTauxNormal', v / 100)} suffix="%" />
          </Field>
          <Field label="Taux de distribution" hint="% du résultat net distribué">
            <NumberInput value={p.tauxDistribution * 100} onChange={(v) => set('tauxDistribution', v / 100)} suffix="%" step={5} />
          </Field>
        </div>
      )}

      {(p.structure === 'SCI a l IR' || p.structure === 'SCI a l IS') && (
        <Field label="Frais de création de la SCI" hint="Statuts, annonce légale, greffe (ponctuel)">
          <NumberInput value={p.fraisCreationSci} onChange={(v) => set('fraisCreationSci', v)} suffix="€" step={50} />
        </Field>
      )}
    </div>
  );
}

function StepRevente({ p, set }) {
  return (
    <div>
      <SectionTitle eyebrow="Étape 6 / 6">Revente</SectionTitle>
      <p style={{ fontSize: 14, color: COLORS.inkSoft, marginTop: -8, marginBottom: 24, lineHeight: 1.6 }}>
        La revente est simulée à la fin de la durée de l'emprunt ({p.dureeEmprunt} ans).
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <Field label="Revalorisation annuelle du bien" hint="Hypothèse prudente : 1 à 2 %/an">
          <NumberInput value={p.revaloAnnuelle * 100} onChange={(v) => set('revaloAnnuelle', v / 100)} suffix="%" step={0.1} />
        </Field>
        <Field label="Frais d'agence à la revente">
          <NumberInput value={p.fraisAgenceVentePct * 100} onChange={(v) => set('fraisAgenceVentePct', v / 100)} suffix="%" step={0.5} />
        </Field>
        <Field label="Forfait travaux (plus-value)" hint="Si détention &gt; 5 ans">
          <NumberInput value={p.forfaitTravauxPv * 100} onChange={(v) => set('forfaitTravauxPv', v / 100)} suffix="%" />
        </Field>
        <Field label="Forfait frais d'acquisition (plus-value)">
          <NumberInput value={p.forfaitNotairePv * 100} onChange={(v) => set('forfaitNotairePv', v / 100)} suffix="%" />
        </Field>
      </div>
    </div>
  );
}


function VitalsBar({ r, p }) {
  const cfAn1 = r.years[0].cfAnnuel;
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(4, 1fr)',
      gap: 1,
      background: COLORS.line,
      border: `1px solid ${COLORS.line}`,
      borderRadius: 6,
      overflow: 'hidden',
      marginBottom: 32,
    }}>
      <div style={{ background: COLORS.paperRaised, padding: '18px 20px' }}>
        <Stat label="Cash-flow annuel (an 1)" value={fmtEurSigned(cfAn1)} tone={cfAn1 >= 0 ? 'positive' : 'negative'} />
      </div>
      <div style={{ background: COLORS.paperRaised, padding: '18px 20px' }}>
        <Stat label="Rentabilité nette-nette" value={fmtPct(r.years[0].rentabNetteNette, 2)} />
      </div>
      <div style={{ background: COLORS.paperRaised, padding: '18px 20px' }}>
        <Stat label="TRI sur la durée du prêt" value={fmtPct(r.tri, 2)} tone={r.tri >= 0 ? 'positive' : 'negative'} />
      </div>
      <div style={{ background: COLORS.paperRaised, padding: '18px 20px' }}>
        <Stat label="Gain net total" value={fmtEurSigned(r.gainTotal)} tone={r.gainTotal >= 0 ? 'positive' : 'negative'} />
      </div>
    </div>
  );
}

const RESULT_TABS = [
  { key: 'synthese', label: 'Synthèse' },
  { key: 'emprunt', label: 'Emprunt' },
  { key: 'fiscalite', label: 'Fiscalité' },
  { key: 'cashflows', label: 'Cash-flows' },
  { key: 'revente', label: 'Revente' },
];

function ResultTabNav({ current, onSelect }) {
  return (
    <div style={{ display: 'flex', gap: 4, marginBottom: 24, flexWrap: 'wrap' }}>
      {RESULT_TABS.map((t) => {
        const active = t.key === current;
        return (
          <button
            key={t.key}
            onClick={() => onSelect(t.key)}
            style={{
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: 500,
              fontFamily: FONT_SANS,
              border: `1px solid ${active ? COLORS.navy : COLORS.line}`,
              borderRadius: 20,
              background: active ? COLORS.navy : 'transparent',
              color: active ? '#FFF' : COLORS.inkSoft,
              cursor: 'pointer',
            }}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

function Card({ children, style }) {
  return (
    <div style={{ background: COLORS.paperRaised, border: `1px solid ${COLORS.line}`, borderRadius: 8, padding: '20px 24px', ...style }}>
      {children}
    </div>
  );
}

function DataRow({ label, value, tone, bold, indent }) {
  const toneColor = tone === 'positive' ? COLORS.green : tone === 'negative' ? COLORS.terracotta : COLORS.ink;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '7px 0', borderBottom: `1px solid ${COLORS.lineSoft}`, paddingLeft: indent ? 16 : 0 }}>
      <span style={{ fontSize: 14, color: bold ? COLORS.ink : COLORS.inkSoft, fontWeight: bold ? 500 : 400 }}>{label}</span>
      <span style={{ fontSize: 14, fontFamily: FONT_MONO, fontWeight: bold ? 600 : 400, color: toneColor, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    </div>
  );
}

function SynthesisView({ r, p }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
      <Card>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Scénario simulé</h3>
        <DataRow label="Ville" value={p.ville} />
        <DataRow label="Surface" value={`${p.surface} m²`} />
        <DataRow label="Type de location" value={p.typeBien} />
        <DataRow label="Structure juridique" value={STRUCTURES.find(s => s.value === p.structure)?.label} />
        <DataRow label="Durée de l'emprunt" value={`${p.dureeEmprunt} ans`} />
      </Card>

      <Card>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Acquisition</h3>
        <DataRow label="Coût total du projet" value={fmtEur(r.acquisition.coutTotalFinal)} bold />
        <DataRow label="Apport personnel" value={fmtEur(r.acquisition.apport)} />
        <DataRow label="Montant emprunté" value={fmtEur(r.acquisition.montantEmprunt)} />
        <DataRow label="Mensualité totale" value={fmtEur(r.emprunt.mensualiteTotale)} />
      </Card>

      <Card>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Exploitation — année 1</h3>
        <DataRow label="Loyer mensuel" value={fmtEur(r.years[0].loyerNetVacance / 12)} />
        <DataRow label="Loyers nets de vacance" value={fmtEur(r.years[0].loyerNetVacance)} />
        <DataRow label="Cash-flow net annuel" value={fmtEurSigned(r.years[0].cfAnnuel)} tone={r.years[0].cfAnnuel >= 0 ? 'positive' : 'negative'} bold />
        <DataRow label="Rentabilité brute" value={fmtPct(r.years[0].rentabBrute, 2)} />
        <DataRow label="Impôt (régime actif)" value={fmtEur(r.years[0].impotActif)} />
      </Card>

      <Card>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Revente en fin d'emprunt</h3>
        <DataRow label="Prix de vente estimé" value={fmtEur(r.revente.prixVente)} />
        <DataRow label="Capital restant dû" value={fmtEur(r.revente.capitalRestantDu)} />
        <DataRow label="Impôt sur la plus-value" value={fmtEur(r.revente.impotPvActif)} />
        <DataRow label="Net vendeur" value={fmtEur(r.revente.netVendeur)} bold tone="positive" />
      </Card>

      <Card style={{ gridColumn: 'span 2', background: COLORS.navyPale, borderColor: COLORS.navySoft }}>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px', color: COLORS.navy }}>Bilan global de l'opération</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 24 }}>
          <Stat label="Cash-flows cumulés (durée du prêt)" value={fmtEurSigned(r.cfCumuleSurDuree)} tone={r.cfCumuleSurDuree >= 0 ? 'positive' : 'negative'} size="sm" />
          <Stat label="TRI" value={fmtPct(r.tri, 2)} tone={r.tri >= 0 ? 'positive' : 'negative'} size="sm" />
          <Stat label="Gain net total" value={fmtEurSigned(r.gainTotal)} tone={r.gainTotal >= 0 ? 'positive' : 'negative'} size="lg" />
        </div>
      </Card>
    </div>
  );
}


function MiniTable({ headers, rows, highlightCol }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i} style={{
                textAlign: i === 0 ? 'left' : 'right',
                padding: '8px 10px',
                borderBottom: `2px solid ${COLORS.navy}`,
                color: COLORS.navy,
                fontWeight: 600,
                fontSize: 12,
                whiteSpace: 'nowrap',
              }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} style={{ background: row.isCurrent ? COLORS.goldPale : 'transparent' }}>
              {row.cells.map((c, ci) => (
                <td key={ci} style={{
                  textAlign: ci === 0 ? 'left' : 'right',
                  padding: '8px 10px',
                  borderBottom: `1px solid ${COLORS.lineSoft}`,
                  fontFamily: ci === 0 ? FONT_SANS : FONT_MONO,
                  fontWeight: row.isCurrent ? 600 : 400,
                  color: row.isCurrent ? COLORS.gold : COLORS.ink,
                  fontVariantNumeric: 'tabular-nums',
                }}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function buildAmortForCapital(capital, tauxAnnuel, dureeAnnees, tauxAssurance) {
  return buildAmortTable(capital, tauxAnnuel, dureeAnnees, tauxAssurance);
}

function EmpruntView({ r, p }) {
  const dureeOptions = [10, 15, 20, 25, 30];
  const tauxEcarts = [-0.01, -0.005, 0, 0.005, 0.01];
  const apportOptions = [0, 0.10, 0.20, 0.30, 0.50];

  const rowsDuree = dureeOptions.map((d) => {
    const a = buildAmortForCapital(r.acquisition.montantEmprunt, p.tauxEmprunt, d, p.tauxAssurance);
    const totalInterets = a.table.slice(0, d).reduce((s, y) => s + y.interets, 0);
    const coutTotal = totalInterets + a.assuranceMensuelle * 12 * d;
    return { isCurrent: d === p.dureeEmprunt, cells: [`${d} ans`, fmtEur(a.mensualiteHorsAssurance), fmtEur(totalInterets), fmtEur(coutTotal)] };
  });

  const rowsTaux = tauxEcarts.map((e) => {
    const taux = p.tauxEmprunt + e;
    const a = buildAmortForCapital(r.acquisition.montantEmprunt, taux, p.dureeEmprunt, p.tauxAssurance);
    const totalInterets = a.table.slice(0, p.dureeEmprunt).reduce((s, y) => s + y.interets, 0);
    const coutTotal = totalInterets + a.assuranceMensuelle * 12 * p.dureeEmprunt;
    return { isCurrent: e === 0, cells: [fmtPct(taux, 2), fmtEur(a.mensualiteHorsAssurance), fmtEur(totalInterets), fmtEur(coutTotal)] };
  });

  const rowsApport = apportOptions.map((ap) => {
    const capital = r.acquisition.coutTotalAvantGarantie * (1 - ap) * (1 + p.fraisGarantiePct);
    const a = buildAmortForCapital(capital, p.tauxEmprunt, p.dureeEmprunt, p.tauxAssurance);
    const totalInterets = a.table.slice(0, p.dureeEmprunt).reduce((s, y) => s + y.interets, 0);
    const coutTotal = totalInterets + a.assuranceMensuelle * 12 * p.dureeEmprunt;
    return { isCurrent: ap === p.apportPct, cells: [fmtPct(ap, 0), fmtEur(capital), fmtEur(a.mensualiteHorsAssurance), fmtEur(totalInterets), fmtEur(coutTotal)] };
  });

  return (
    <div>
      <Card style={{ marginBottom: 20 }}>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Synthèse de l'emprunt</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20 }}>
          <Stat label="Capital emprunté" value={fmtEur(r.acquisition.montantEmprunt)} size="sm" />
          <Stat label="Mensualité totale" value={fmtEur(r.emprunt.mensualiteTotale)} size="sm" />
          <Stat label="Coût total du crédit" value={fmtEur(r.emprunt.table.slice(0, p.dureeEmprunt).reduce((s, y) => s + y.totalVerse, 0) - r.acquisition.montantEmprunt)} size="sm" />
          <Stat label="Durée" value={`${p.dureeEmprunt} ans`} size="sm" />
        </div>
      </Card>

      <Card style={{ marginBottom: 20 }}>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 16, fontWeight: 500, margin: '0 0 6px' }}>Intérêts payés selon la durée</h3>
        <p style={{ fontSize: 12, color: COLORS.inkFaint, margin: '0 0 14px' }}>À capital emprunté constant. La ligne en surbrillance correspond à votre scénario.</p>
        <MiniTable headers={['Durée', 'Mensualité', 'Total intérêts', 'Coût total du crédit']} rows={rowsDuree} />
      </Card>

      <Card style={{ marginBottom: 20 }}>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 16, fontWeight: 500, margin: '0 0 6px' }}>Intérêts payés selon le taux d'emprunt</h3>
        <p style={{ fontSize: 12, color: COLORS.inkFaint, margin: '0 0 14px' }}>Écarts de ±1 point autour de votre taux actuel, durée constante.</p>
        <MiniTable headers={['Taux', 'Mensualité', 'Total intérêts', 'Coût total du crédit']} rows={rowsTaux} />
      </Card>

      <Card>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 16, fontWeight: 500, margin: '0 0 6px' }}>Intérêts payés selon le taux de financement</h3>
        <p style={{ fontSize: 12, color: COLORS.inkFaint, margin: '0 0 14px' }}>Le capital emprunté varie selon l'apport ; durée et taux constants.</p>
        <MiniTable headers={['Apport', 'Capital emprunté', 'Mensualité', 'Total intérêts', 'Coût total du crédit']} rows={rowsApport} />
      </Card>
    </div>
  );
}



const REGIME_LABELS = {
  'Nom propre (nu - foncier reel)': 'Nom propre',
  'LMNP (reel)': 'LMNP réel',
  'SCI a l IR': "SCI à l'IR",
  'SCI a l IS': "SCI à l'IS",
};

function FiscaliteComparisonView({ p }) {
  const results = useMemo(() => {
    const out = {};
    for (const s of STRUCTURES) {
      out[s.value] = computeAll({ ...p, structure: s.value });
    }
    return out;
  }, [p]);

  const an1 = p; // year index 0
  const activeStructure = p.structure;

  return (
    <div>
      <Card style={{ marginBottom: 20 }}>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 4px' }}>Comparaison des 4 régimes — année 1</h3>
        <p style={{ fontSize: 12, color: COLORS.inkFaint, margin: '0 0 16px' }}>Le régime en surbrillance est celui actuellement sélectionné dans vos paramètres.</p>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '8px 10px', borderBottom: `2px solid ${COLORS.navy}`, color: COLORS.navy, fontWeight: 600, fontSize: 12 }}>Indicateur</th>
                {STRUCTURES.map((s) => (
                  <th key={s.value} style={{
                    textAlign: 'right', padding: '8px 10px', borderBottom: `2px solid ${COLORS.navy}`,
                    color: s.value === activeStructure ? COLORS.gold : COLORS.navy, fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap',
                  }}>{REGIME_LABELS[s.value]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                ['Résultat avant impôt (an 1)', (s) => results[s].years[0].cfLoyers + results[s].years[0].cfCharges, fmtEur],
                ['Impôt année 1', (s) => results[s].years[0].impotActif, fmtEur],
                ['Cash-flow net annuel (an 1)', (s) => results[s].years[0].cfAnnuel, fmtEurSigned],
                ['Rentabilité nette-nette (an 1)', (s) => results[s].years[0].rentabNetteNette, (v) => fmtPct(v, 2)],
                ['Impôt sur la plus-value (revente)', (s) => results[s].revente.impotPvActif, fmtEur],
                ['Net vendeur', (s) => results[s].revente.netVendeur, fmtEur],
                ['TRI', (s) => results[s].tri, (v) => fmtPct(v, 2)],
                ['Gain net total', (s) => results[s].gainTotal, fmtEurSigned],
              ].map(([label, getter, formatter], i) => (
                <tr key={i}>
                  <td style={{ padding: '8px 10px', borderBottom: `1px solid ${COLORS.lineSoft}`, color: COLORS.inkSoft }}>{label}</td>
                  {STRUCTURES.map((s) => {
                    const val = getter(s.value);
                    const isCurrent = s.value === activeStructure;
                    return (
                      <td key={s.value} style={{
                        textAlign: 'right', padding: '8px 10px', borderBottom: `1px solid ${COLORS.lineSoft}`,
                        fontFamily: FONT_MONO, fontWeight: isCurrent ? 600 : 400,
                        color: isCurrent ? COLORS.gold : (val < 0 ? COLORS.terracotta : COLORS.ink),
                        background: isCurrent ? COLORS.goldPale : 'transparent',
                        fontVariantNumeric: 'tabular-nums',
                      }}>{formatter(val)}</td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Détail du régime actif — {REGIME_LABELS[activeStructure]}</h3>
        <RegimeDetail structure={activeStructure} result={results[activeStructure]} p={p} />
      </Card>
    </div>
  );
}

function RegimeDetail({ structure, result, p }) {
  const y = result.years[0];
  if (structure === 'Nom propre (nu - foncier reel)' || structure === 'SCI a l IR') {
    const reg = structure === 'Nom propre (nu - foncier reel)' ? y.r1 : y.r3;
    return (
      <div>
        <DataRow label="Résultat foncier" value={fmtEurSigned(reg.resultatFoncier)} tone={reg.resultatFoncier >= 0 ? 'positive' : 'negative'} />
        <DataRow label="Déficit imputable sur revenu global" value={fmtEur(reg.deficitImputable)} indent />
        <DataRow label="Base imposable" value={fmtEur(reg.baseImposable)} />
        <DataRow label="Impôt sur le revenu" value={fmtEur(reg.impotIr)} indent />
        <DataRow label="Prélèvements sociaux" value={fmtEur(reg.prelevSociaux)} indent />
        <DataRow label="Économie d'impôt (déficit)" value={fmtEur(-reg.economieDeficit)} indent />
        <DataRow label="Impôt total net" value={fmtEur(reg.impotTotal)} bold />
        {structure === 'SCI a l IR' && (
          <p style={{ fontSize: 12, color: COLORS.inkFaint, marginTop: 12, fontStyle: 'italic' }}>
            La SCI à l'IR ne peut juridiquement pratiquer que la location nue.
          </p>
        )}
      </div>
    );
  }
  if (structure === 'LMNP (reel)') {
    const reg = y.r2;
    return (
      <div>
        <DataRow label="Résultat avant amortissement" value={fmtEurSigned(reg.resultatAvantAmort)} tone={reg.resultatAvantAmort >= 0 ? 'positive' : 'negative'} />
        <DataRow label="Amortissement disponible" value={fmtEur(reg.amortDisponible)} indent />
        <DataRow label="Amortissement utilisé" value={fmtEur(reg.amortUtilise)} indent />
        <DataRow label="Amortissement reporté (cumulé)" value={fmtEur(reg.amortReportCumule)} indent />
        <DataRow label="Base imposable BIC" value={fmtEur(reg.baseImposable)} />
        <DataRow label="Impôt sur le revenu" value={fmtEur(reg.impotIr)} indent />
        <DataRow label="Prélèvements sociaux" value={fmtEur(reg.prelevSociaux)} indent />
        <DataRow label="Impôt total net" value={fmtEur(reg.impotTotal)} bold />
        <p style={{ fontSize: 12, color: COLORS.inkFaint, marginTop: 12, fontStyle: 'italic' }}>
          L'amortissement ne peut pas créer de déficit ; l'excédent est reporté sans limite de temps.
        </p>
      </div>
    );
  }
  const reg = y.r4;
  return (
    <div>
      <DataRow label="Résultat avant amortissement" value={fmtEurSigned(reg.resultatAvantAmort)} tone={reg.resultatAvantAmort >= 0 ? 'positive' : 'negative'} />
      <DataRow label="Dotation amortissement" value={fmtEur(reg.amortIS)} indent />
      <DataRow label="Résultat fiscal avant report" value={fmtEurSigned(reg.resultatFiscalAvantReport)} />
      <DataRow label="Stock de déficit reportable (début)" value={fmtEur(reg.stockDeficitDebut)} indent />
      <DataRow label="Bénéfice imposable" value={fmtEur(reg.beneficeImposable)} />
      <DataRow label="IS taux réduit (15 %)" value={fmtEur(reg.isReduit)} indent />
      <DataRow label="IS taux normal (25 %)" value={fmtEur(reg.isNormal)} indent />
      <DataRow label="Résultat net après IS" value={fmtEur(reg.resultatNetApresIs)} />
      <DataRow label="Dividendes distribués" value={fmtEur(reg.dividendes)} indent />
      <DataRow label="Flat tax (PFU) sur dividendes" value={fmtEur(reg.pfu)} indent />
      <DataRow label="Impôt total net" value={fmtEur(reg.impotTotal)} bold />
      <p style={{ fontSize: 12, color: COLORS.inkFaint, marginTop: 12, fontStyle: 'italic' }}>
        Hypothèse : {fmtPct(p.tauxDistribution, 0)} du résultat net est distribué aux associés (modifiable à l'étape Fiscalité).
      </p>
    </div>
  );
}


function CashflowChart({ years, dureeEmprunt }) {
  const data = years.slice(0, dureeEmprunt);
  const w = 640, h = 220, padL = 56, padB = 28, padT = 12, padR = 12;
  const innerW = w - padL - padR, innerH = h - padT - padB;
  const values = data.map((y) => y.cfAnnuel);
  const maxAbs = Math.max(Math.abs(Math.min(...values, 0)), Math.abs(Math.max(...values, 0)), 1);
  const zeroY = padT + innerH / 2;
  const scaleY = (innerH / 2) / maxAbs;
  const barW = innerW / data.length * 0.62;
  const gap = innerW / data.length;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <line x1={padL} y1={zeroY} x2={w - padR} y2={zeroY} stroke={COLORS.inkFaint} strokeWidth="1" />
      {data.map((y, i) => {
        const v = y.cfAnnuel;
        const barH = Math.abs(v) * scaleY;
        const x = padL + i * gap + (gap - barW) / 2;
        const barY = v >= 0 ? zeroY - barH : zeroY;
        const positive = v >= 0;
        if ((i + 1) % 5 !== 0 && i !== 0 && i !== data.length - 1) {
          return <rect key={i} x={x} y={barY} width={barW} height={Math.max(barH, 0.5)} fill={positive ? COLORS.green : COLORS.terracotta} opacity={0.85} />;
        }
        return (
          <g key={i}>
            <rect x={x} y={barY} width={barW} height={Math.max(barH, 0.5)} fill={positive ? COLORS.green : COLORS.terracotta} opacity={0.85} />
            <text x={x + barW / 2} y={h - padB + 14} textAnchor="middle" fontSize="9" fill={COLORS.inkFaint} fontFamily={FONT_MONO}>{y.annee || i + 1}</text>
          </g>
        );
      })}
      <text x={padL - 8} y={padT + 4} textAnchor="end" fontSize="9" fill={COLORS.inkFaint} fontFamily={FONT_MONO}>{fmtEur(maxAbs)}</text>
      <text x={padL - 8} y={zeroY + 3} textAnchor="end" fontSize="9" fill={COLORS.inkFaint} fontFamily={FONT_MONO}>0 €</text>
      <text x={padL - 8} y={h - padB} textAnchor="end" fontSize="9" fill={COLORS.inkFaint} fontFamily={FONT_MONO}>−{fmtEur(maxAbs).replace('−','')}</text>
    </svg>
  );
}

function CashflowsView({ r, p }) {
  const [expanded, setExpanded] = useState(false);
  const yearsShown = expanded ? p.dureeEmprunt : Math.min(10, p.dureeEmprunt);

  return (
    <div>
      <Card style={{ marginBottom: 20 }}>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Cash-flow net annuel</h3>
        <CashflowChart years={r.years} dureeEmprunt={p.dureeEmprunt} />
      </Card>

      <Card style={{ marginBottom: 20 }}>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Détail annuel</h3>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr>
                {['Année', 'Loyers', 'Charges', 'Emprunt', 'Impôt', 'Cash-flow', 'Rentab. nette-nette', 'Cash-on-cash'].map((h, i) => (
                  <th key={i} style={{ textAlign: i === 0 ? 'left' : 'right', padding: '7px 9px', borderBottom: `2px solid ${COLORS.navy}`, color: COLORS.navy, fontWeight: 600, fontSize: 11, whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.years.slice(0, yearsShown).map((y, i) => (
                <tr key={i}>
                  <td style={{ padding: '6px 9px', borderBottom: `1px solid ${COLORS.lineSoft}`, fontFamily: FONT_MONO }}>{i + 1}</td>
                  <td style={{ padding: '6px 9px', borderBottom: `1px solid ${COLORS.lineSoft}`, textAlign: 'right', fontFamily: FONT_MONO }}>{fmtEur(y.cfLoyers)}</td>
                  <td style={{ padding: '6px 9px', borderBottom: `1px solid ${COLORS.lineSoft}`, textAlign: 'right', fontFamily: FONT_MONO }}>{fmtEur(y.cfCharges)}</td>
                  <td style={{ padding: '6px 9px', borderBottom: `1px solid ${COLORS.lineSoft}`, textAlign: 'right', fontFamily: FONT_MONO }}>{fmtEur(y.cfMensualite)}</td>
                  <td style={{ padding: '6px 9px', borderBottom: `1px solid ${COLORS.lineSoft}`, textAlign: 'right', fontFamily: FONT_MONO }}>{fmtEur(y.cfImpot)}</td>
                  <td style={{ padding: '6px 9px', borderBottom: `1px solid ${COLORS.lineSoft}`, textAlign: 'right', fontFamily: FONT_MONO, fontWeight: 600, color: y.cfAnnuel >= 0 ? COLORS.green : COLORS.terracotta }}>{fmtEurSigned(y.cfAnnuel)}</td>
                  <td style={{ padding: '6px 9px', borderBottom: `1px solid ${COLORS.lineSoft}`, textAlign: 'right', fontFamily: FONT_MONO }}>{fmtPct(y.rentabNetteNette, 2)}</td>
                  <td style={{ padding: '6px 9px', borderBottom: `1px solid ${COLORS.lineSoft}`, textAlign: 'right', fontFamily: FONT_MONO }}>{fmtPct(y.cashOnCash, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {p.dureeEmprunt > 10 && (
          <button onClick={() => setExpanded(!expanded)} style={{ marginTop: 14, padding: '7px 14px', fontSize: 13, border: `1px solid ${COLORS.line}`, borderRadius: 4, background: 'transparent', color: COLORS.navy, cursor: 'pointer', fontFamily: FONT_SANS }}>
            {expanded ? 'Afficher moins' : `Afficher les ${p.dureeEmprunt} années`}
          </button>
        )}
      </Card>

      <Card>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Taux de rentabilité interne (TRI)</h3>
        <p style={{ fontSize: 13, color: COLORS.inkSoft, lineHeight: 1.6, margin: '0 0 14px' }}>
          Calculé sur l'apport initial, les cash-flows nets annuels et le net vendeur de la revente en fin de prêt.
        </p>
        <Stat label={`TRI sur ${p.dureeEmprunt} ans`} value={fmtPct(r.tri, 2)} tone={r.tri >= 0 ? 'positive' : 'negative'} size="lg" />
      </Card>
    </div>
  );
}

function ReventeView({ r, p }) {
  const isSciIs = p.structure === 'SCI a l IS';
  return (
    <div>
      <Card style={{ marginBottom: 20 }}>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Valeur de revente</h3>
        <DataRow label="Durée de détention" value={`${r.revente.dureeDetention} ans`} />
        <DataRow label="Prix de vente estimé" value={fmtEur(r.revente.prixVente)} bold />
        <DataRow label="Frais d'agence à la revente" value={fmtEur(-r.revente.fraisAgenceVente)} />
        <DataRow label="Prix de vente net" value={fmtEur(r.revente.prixVenteNet)} bold />
        <DataRow label="Capital restant dû" value={fmtEur(-r.revente.capitalRestantDu)} />
      </Card>

      {!isSciIs ? (
        <Card style={{ marginBottom: 20 }}>
          <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Plus-value — régime des particuliers</h3>
          <DataRow label="Prix d'acquisition majoré" value={fmtEur(r.revente.prixAcquisitionMajore)} />
          <DataRow label="dont frais d'acquisition (forfait)" value={fmtEur(r.revente.majoNotairePv)} indent />
          <DataRow label="dont travaux" value={fmtEur(r.revente.majoTravauxPv)} indent />
          {r.revente.reintegrationAmortLmnp !== 0 && (
            <DataRow label="dont réintégration amortissements LMNP" value={fmtEur(r.revente.reintegrationAmortLmnp)} indent tone="negative" />
          )}
          <DataRow label="Plus-value brute" value={fmtEur(r.revente.pvBrute)} bold />
          <DataRow label="Abattement durée détention — IR" value={fmtPct(r.revente.abattIr, 0)} indent />
          <DataRow label="Abattement durée détention — Prélèv. sociaux" value={fmtPct(r.revente.abattPs, 0)} indent />
          <DataRow label="Impôt sur le revenu (19 %)" value={fmtEur(r.revente.impotIrPv)} indent />
          <DataRow label="Prélèvements sociaux" value={fmtEur(r.revente.psPv)} indent />
          <DataRow label="Surtaxe plus-values élevées" value={fmtEur(r.revente.surtaxePv)} indent />
          <DataRow label="Impôt total sur la plus-value" value={fmtEur(r.revente.impotPvParticuliers)} bold />
        </Card>
      ) : (
        <Card style={{ marginBottom: 20 }}>
          <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px' }}>Plus-value professionnelle — SCI à l'IS</h3>
          <p style={{ fontSize: 12, color: COLORS.inkFaint, margin: '0 0 12px', fontStyle: 'italic' }}>
            Calculée sur la valeur nette comptable, sans abattement pour durée de détention.
          </p>
          <DataRow label="Valeur nette comptable" value={fmtEur(r.revente.valeurNetteComptable)} />
          <DataRow label="Plus-value professionnelle brute" value={fmtEur(r.revente.pvProfessionnelle)} bold />
          <DataRow label="Stock de déficit reportable disponible" value={fmtEur(r.revente.stockDispo)} indent />
          <DataRow label="Bénéfice imposable" value={fmtEur(r.revente.beneficeImposablePv)} />
          <DataRow label="IS taux réduit (15 %)" value={fmtEur(r.revente.isPvReduit)} indent />
          <DataRow label="IS taux normal (25 %)" value={fmtEur(r.revente.isPvNormal)} indent />
          <DataRow label="Résultat net après IS" value={fmtEur(r.revente.resultatNetPvApresIs)} />
          <DataRow label="Flat tax (PFU) sur distribution" value={fmtEur(r.revente.pfuPv)} indent />
          <DataRow label="Impôt total sur la plus-value" value={fmtEur(r.revente.impotPvSciIs)} bold />
        </Card>
      )}

      <Card style={{ background: COLORS.navyPale, borderColor: COLORS.navySoft }}>
        <h3 style={{ fontFamily: FONT_SERIF, fontSize: 17, fontWeight: 500, margin: '0 0 14px', color: COLORS.navy }}>Net vendeur</h3>
        <Stat label="Prix de vente net − capital restant dû − impôt plus-value" value={fmtEur(r.revente.netVendeur)} tone="positive" size="lg" />
      </Card>
    </div>
  );
}


function StepFormPanel({ stepIndex, setStepIndex, p, set }) {
  const stepComponents = [StepBien, StepFinancement, StepLocation, StepCharges, StepFiscalite, StepRevente];
  const StepComponent = stepComponents[stepIndex];
  return (
    <div>
      <StepNav current={stepIndex} onSelect={setStepIndex} />
      <StepComponent p={p} set={set} />
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 36, paddingTop: 20, borderTop: `1px solid ${COLORS.line}` }}>
        <button
          onClick={() => setStepIndex(Math.max(0, stepIndex - 1))}
          disabled={stepIndex === 0}
          style={{
            padding: '10px 18px', fontSize: 14, fontWeight: 500, fontFamily: FONT_SANS,
            border: `1px solid ${COLORS.line}`, borderRadius: 4, background: 'transparent',
            color: stepIndex === 0 ? COLORS.inkFaint : COLORS.inkSoft,
            cursor: stepIndex === 0 ? 'default' : 'pointer',
          }}
        >
          ← Précédent
        </button>
        <button
          onClick={() => setStepIndex(Math.min(STEPS.length - 1, stepIndex + 1))}
          disabled={stepIndex === STEPS.length - 1}
          style={{
            padding: '10px 18px', fontSize: 14, fontWeight: 500, fontFamily: FONT_SANS,
            border: `1px solid ${COLORS.navy}`, borderRadius: 4,
            background: stepIndex === STEPS.length - 1 ? 'transparent' : COLORS.navy,
            color: stepIndex === STEPS.length - 1 ? COLORS.inkFaint : '#FFF',
            cursor: stepIndex === STEPS.length - 1 ? 'default' : 'pointer',
          }}
        >
          Suivant →
        </button>
      </div>
    </div>
  );
}

function ResultsPanel({ r, p, resultTab, setResultTab }) {
  return (
    <div>
      <ResultTabNav current={resultTab} onSelect={setResultTab} />
      {resultTab === 'synthese' && <SynthesisView r={r} p={p} />}
      {resultTab === 'emprunt' && <EmpruntView r={r} p={p} />}
      {resultTab === 'fiscalite' && <FiscaliteComparisonView p={p} />}
      {resultTab === 'cashflows' && <CashflowsView r={r} p={p} />}
      {resultTab === 'revente' && <ReventeView r={r} p={p} />}
    </div>
  );
}

export default function App() {
  const [p, setP] = useState(DEFAULT_PARAMS);
  const [stepIndex, setStepIndex] = useState(0);
  const [resultTab, setResultTab] = useState('synthese');

  const set = (key, value) => setP((prev) => ({ ...prev, [key]: value }));
  const r = useMemo(() => computeAll(p), [p]);

  return (
    <div style={{ fontFamily: FONT_SANS, background: COLORS.paper, minHeight: '100vh', color: COLORS.ink }}>
      <GoogleFontsLoader />
      <div style={{ maxWidth: 1180, margin: '0 auto', padding: '40px 32px 80px' }}>
        <header style={{ marginBottom: 36 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.gold, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 8 }}>
            Simulateur d'investissement locatif
          </div>
          <h1 style={{ fontFamily: FONT_SERIF, fontSize: 34, fontWeight: 500, margin: 0, color: COLORS.ink, lineHeight: 1.15 }}>
            Location longue durée — analyse complète
          </h1>
          <p style={{ fontSize: 15, color: COLORS.inkSoft, marginTop: 10, maxWidth: 640, lineHeight: 1.6 }}>
            Financement, fiscalité, cash-flows et revente, un scénario à la fois. Tous les chiffres se mettent à jour en temps réel.
          </p>
        </header>

        <VitalsBar r={r} p={p} />

        <div style={{ display: 'grid', gridTemplateColumns: '440px 1fr', gap: 32, alignItems: 'start' }}>
          <div style={{ background: COLORS.paperRaised, border: `1px solid ${COLORS.line}`, borderRadius: 10, padding: '28px 32px', position: 'sticky', top: 24 }}>
            <StepFormPanel stepIndex={stepIndex} setStepIndex={setStepIndex} p={p} set={set} />
          </div>

          <div>
            <ResultsPanel r={r} p={p} resultTab={resultTab} setResultTab={setResultTab} />
          </div>
        </div>

        <footer style={{ marginTop: 56, paddingTop: 20, borderTop: `1px solid ${COLORS.line}`, fontSize: 12, color: COLORS.inkFaint, lineHeight: 1.6 }}>
          Simulation indicative basée sur les paramètres saisis et le barème fiscal 2026. Les hypothèses de revalorisation, de vacance et de taux sont à ajuster selon votre marché local. Ceci ne constitue pas un conseil fiscal ou financier personnalisé.
        </footer>
      </div>
    </div>
  );
}

