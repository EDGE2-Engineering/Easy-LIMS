const PAGINATION = {
  kvFirst: 10,
  kvCont: 14,
  tableFirst: 7,
  tableCont: 10,
  listFirst: 6,
  listCont: 8,
};

export const formatKey = (key) =>
  key
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (s) => s.toUpperCase());

export const formatDisplayValue = (val) => {
  if (val == null || val === '') return '';
  if (Array.isArray(val)) return val.map(formatDisplayValue).filter(Boolean).join(', ');
  if (typeof val === 'object') {
    if ('key' in val && 'value' in val) {
      return val.key ? `${val.key}: ${val.value ?? ''}` : String(val.value ?? '');
    }
    if ('value' in val) return String(val.value ?? '');
    return Object.entries(val)
      .map(([k, v]) => `${formatKey(k)}: ${formatDisplayValue(v)}`)
      .filter(Boolean)
      .join('; ');
  }
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  return String(val);
};

const isNonEmpty = (v) => {
  if (v == null || v === '' || v === false) return false;
  if (Array.isArray(v)) return v.some(isNonEmpty);
  if (typeof v === 'object') return Object.values(v).some(isNonEmpty);
  return true;
};

export const rowHasData = (row) => {
  if (!row || typeof row !== 'object') return false;
  return Object.entries(row).some(([k, v]) => {
    if (k === 'useForReport' && v === false) return false;
    return isNonEmpty(v);
  });
};

const chunk = (arr, size) => {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
};

const paginateChunks = (items, firstSize, contSize) => {
  if (!items.length) return [];
  if (items.length <= firstSize) return [items];
  const pages = [items.slice(0, firstSize)];
  let remaining = items.slice(firstSize);
  while (remaining.length) {
    pages.push(remaining.slice(0, contSize));
    remaining = remaining.slice(contSize);
  }
  return pages;
};

const filterKvRows = (rows) =>
  (rows || [])
    .map((r) => {
      if (!r) return null;
      if (typeof r === 'string') {
        const trimmed = r.trim();
        return trimmed ? { key: trimmed, value: '' } : null;
      }
      if ('code' in r || 'description' in r) {
        const code = String(r.code ?? '').trim();
        const desc = String(r.description ?? '').trim();
        if (!code && !desc) return null;
        return { key: code || desc, value: code ? desc : '' };
      }
      if (r.key?.trim() || r.value?.trim()) {
        return r;
      }
      return null;
    })
    .filter(Boolean);

export const normalizeReportData = (formData) => ({
  reportId: formData.reportId || '',
  reportCreatedOn: formData.reportCreatedOn || new Date().toISOString().split('T')[0],
  projectName: formData.projectName || formData.projectDetails || formData.projectType || '',
  projectDetails: formData.projectDetails || '',
  projectType: formData.projectType || '',
  client: formData.client || '',
  clientAddress: formData.clientAddress || '',
  siteId: formData.siteId || '',
  siteName: formData.siteName || '',
  anchorId: formData.anchorId || '',
  siteAddress: formData.siteAddress || '',
  surveyDate: formData.surveyDate || '',
  groundWaterTable: formData.groundWaterTable || '',
  latitude: formData.latitude || '',
  longitude: formData.longitude || '',
  depthOfFoundation: formData.depthOfFoundation || '',
  recommendations:
    typeof formData.recommendations === 'string'
      ? formData.recommendations.trim()
      : formatDisplayValue(formData.recommendations),
  conclusions: (formData.conclusions || [])
    .map((c) => (typeof c === 'object' && c !== null ? c.value : c))
    .filter((c) => c?.trim()),
  isCodes: filterKvRows(formData.isCodes),
  surveyReport: filterKvRows(formData.surveyReport),
  surveyReportNote: formData.includeSurveyReportNote ? formData.surveyReportNote?.trim() : '',
  boreholeLogs: formData.boreholeLogs || [],
  maxDepths: formData.maxDepths || [],
  latitudes: formData.latitudes || [],
  longitudes: formData.longitudes || [],
  startDates: formData.startDates || [],
  completionDates: formData.completionDates || [],
  gwtValues: formData.gwtValues || [],
  locations: formData.locations || [],
  structureTypes: formData.structureTypes || [],
  methodOfBoring: formData.methodOfBoring || '',
  rlValuesNote: formData.rlValuesNote || '',
  labTestResults: formData.labTestResults || [],
  grainSizeAnalysis: formData.grainSizeAnalysis || [],
  sbcDetails: formData.sbcDetails || [],
  subSoilProfile: formData.subSoilProfile || [],
  directShearResults: formData.directShearResults || [],
  chemicalAnalysis: formData.chemicalAnalysis || [],
  pointLoadStrength: formData.pointLoadStrength || [],
  pointLoadStrengthLump: formData.pointLoadStrengthLump || [],
  foundationRockFormations: formData.foundationRockFormations || [],
  sitePhotos: (formData.sitePhotos || []).filter(Boolean),
});

const boreholeCell = (row, col) => {
  switch (col.key) {
    case 'waterTable':
      return row.waterTable ? 'Yes' : '';
    case 'spt':
      return [row.spt1, row.spt2, row.spt3].filter(Boolean).join(' / ');
    case 'shear':
      return `C: ${row.shearParameters?.cValue || '-'} | Φ: ${row.shearParameters?.phiValue || '-'}`;
    default:
      return formatDisplayValue(row[col.key]);
  }
};

export const BOREHOLE_COLUMNS = [
  { key: 'depth', label: 'Depth (m)' },
  { key: 'natureOfSampling', label: 'Nature' },
  { key: 'soilType', label: 'Soil Type' },
  { key: 'waterTable', label: 'WT' },
  { key: 'spt', label: 'SPT' },
  { key: 'shear', label: 'Shear Params' },
  { key: 'coreLength', label: 'Core Len' },
  { key: 'coreRecovery', label: 'Recovery %' },
  { key: 'rqd', label: 'RQD %' },
  { key: 'sbc', label: 'SBC' },
];

export const LAB_COLUMNS = [
  { key: 'depth', label: 'Depth (m)' },
  { key: 'bulkDensity', label: 'Bulk Density' },
  { key: 'moistureContent', label: 'Moisture %' },
  { key: 'grainSize', label: 'Grain Size (G/S/SC)' },
  { key: 'atterberg', label: 'Atterberg (LL/PL/PI)' },
  { key: 'specificGravity', label: 'Sp. Gravity' },
  { key: 'freeSwellIndex', label: 'FSI' },
  { key: 'shrinkage', label: 'Shrinkage (SL / R)' },
  { key: 'lightCompaction', label: 'Light Compaction' },
  { key: 'heavyCompaction', label: 'Heavy Compaction' },
  { key: 'labCbr', label: 'Lab CBR' },
  { key: 'fieldCbr', label: 'Field CBR' },
  { key: 'pointLoadIndex', label: 'Point Load Index' },
  { key: 'ucs', label: 'UCS of Rock' },
];

export const getLabCell = (row, col) => {
  switch (col.key) {
    case 'grainSize':
      return [
        row.grainSizeDistribution?.gravel,
        row.grainSizeDistribution?.sand,
        row.grainSizeDistribution?.siltAndClay,
      ]
        .filter(Boolean)
        .join(' / ');
    case 'atterberg':
      return [
        row.atterbergLimits?.liquidLimit,
        row.atterbergLimits?.plasticLimit,
        row.atterbergLimits?.plasticityIndex,
      ]
        .filter(Boolean)
        .join(' / ');
    case 'shrinkage':
      return row.shrinkageLimit
        ? `${String(row.shrinkageLimit).endsWith('%') ? row.shrinkageLimit : `${row.shrinkageLimit}%`}${
            row.shrinkageRatio ? ` (R: ${row.shrinkageRatio})` : ''
          }`
        : '-';
    case 'lightCompaction':
      return row.lightCompaction?.mdd
        ? `${row.lightCompaction.mdd} g/cc • ${row.lightCompaction.omc}%`
        : '-';
    case 'heavyCompaction':
      return row.heavyCompaction?.mdd
        ? `${row.heavyCompaction.mdd} g/cc • ${row.heavyCompaction.omc}%`
        : '-';
    case 'labCbr':
      return row.labCbr?.reportedCbr
        ? `${row.labCbr.reportedCbr}% (${row.labCbr.condition || 'Soaked'})`
        : '-';
    case 'fieldCbr':
      return row.fieldCbr?.reportedCbr
        ? `${row.fieldCbr.reportedCbr}% (${row.fieldCbr.condition || 'Soaked'})`
        : '-';
    case 'pointLoadIndex':
      return row.pointLoadIndex?.reportedPli
        ? `${row.pointLoadIndex.reportedPli} MPa (${row.pointLoadIndex.testingType || 'Unsoaked'})`
        : '-';
    case 'ucs':
      return row.ucs?.reportedUcs
        ? `${row.ucs.reportedUcs} MPa (${row.ucs.testingType || 'Unsoaked'})`
        : '-';
    default:
      return formatDisplayValue(row[col.key]);
  }
};

export const GRAIN_SIZE_COLUMNS = [
  { key: 'depth', label: 'Depth (m)' },
  { key: 'sieve0', label: '10mm' },
  { key: 'sieve1', label: '4.75mm' },
  { key: 'sieve2', label: '2.36mm' },
  { key: 'sieve3', label: '2mm' },
  { key: 'sieve4', label: '1.18mm' },
  { key: 'sieve5', label: '0.60mm' },
  { key: 'sieve6', label: '0.425mm' },
  { key: 'sieve7', label: '0.30mm' },
  { key: 'sieve8', label: '0.15mm' },
  { key: 'sieve9', label: '0.075mm' },
  { key: 'sieve10', label: 'Pan' },
];

export const SBC_COLUMNS = [
  { key: 'structure', label: 'Structure' },
  { key: 'chainage', label: 'Location' },
  { key: 'depthFromGL', label: 'Foundation Depth from GL' },
  { key: 'scourDepthFromGL', label: 'Scour Depth from GL' },
  { key: 'strata', label: 'Strata' },
  { key: 'fieldNValue', label: 'Field N Value' },
  { key: 'typeOfCorrection', label: 'Type of Correction' },
  { key: 'cpLayerThickness', label: 'CP Layer Thickness' },
  { key: 'liquidLimit', label: 'Liquid Limit' },
  { key: 'width', label: 'Width (m)' },
  { key: 'footingLength', label: 'Length (m)' },
  { key: 'shapeOfFooting', label: 'Shape of Footing' },
];

export const SUBSOIL_COLUMNS = [
  { key: 'depth', label: 'Depth (m)' },
  { key: 'description', label: 'Description' },
];

export const ROCK_COLUMNS = [
  { key: 'rock', label: 'Rock' },
  { key: 'strength', label: 'Strength' },
  { key: 'rqd', label: 'RQD' },
  { key: 'spacingDiscontinuity', label: 'Spacing' },
  { key: 'conditionOfDiscontinuity', label: 'Condition' },
  { key: 'gwtCondition', label: 'GWT' },
  { key: 'discontinuityOrientation', label: 'Orientation' },
  { key: 'rockGrade', label: 'Grade' },
  { key: 'inferredNetSbp', label: 'Net SBP' },
];

const flattenChemicalRows = (entries) => {
  const rows = [];
  (entries || []).forEach((entry, idx) => {
    if (!rowHasData(entry)) return;
    const base = {
      sample: `Sample ${idx + 1}`,
      phValue: entry.phValue,
      sulphates: entry.sulphates,
      chlorides: entry.chlorides,
    };
    if (rowHasData(base)) rows.push(base);
    (entry.additionalKeys || []).forEach((k) => {
      if (k?.key?.trim() || k?.value?.trim()) {
        rows.push({ sample: k.key, phValue: k.value, sulphates: '', chlorides: '' });
      }
    });
  });
  return rows;
};

const flattenDirectShearRows = (levelRows) => {
  const rows = [];
  (levelRows || []).forEach((entry) => {
    if (!rowHasData(entry)) return;
    rows.push({
      depth: entry.depthOfSample,
      shearBoxSize: entry.shearBoxSize,
      cValue: entry.cValue,
      phiValue: entry.phiValue,
      stresses: (entry.stressReadings || [])
        .filter((s) => s.normalStress || s.shearStress)
        .map((s) => `σ=${s.normalStress || '-'}, τ=${s.shearStress || '-'}`)
        .join('; '),
    });
  });
  return rows;
};

const flattenPointLoadRows = (levelRows, isLump = false) => {
  const rows = [];
  (levelRows || []).forEach((entry) => {
    (entry.readings || []).forEach((reading) => {
      const row = {
        depth: entry.depth,
        loadAtFailure: reading.loadAtFailure,
        d50: reading.d50,
        d: reading.d,
        ucs: reading.ucs,
        ...(isLump ? { w: reading.w } : {}),
      };
      if (rowHasData(row)) rows.push(row);
    });
  });
  return rows;
};

const addTableSectionPages = (pages, title, columns, rows, getCell) => {
  const filtered = rows.filter(rowHasData);
  if (!filtered.length) return;
  const chunks = paginateChunks(filtered, PAGINATION.tableFirst, PAGINATION.tableCont);
  chunks.forEach((chunkRows, i) => {
    pages.push({
      isFirstPage: false,
      isContinuation: i > 0,
      sectionTitle: i === 0 ? title : `${title} (Continued)`,
      blocks: [
        {
          type: 'data-table',
          title: i === 0 ? title : `${title} (Continued)`,
          columns,
          rows: chunkRows,
          getCell,
        },
      ],
    });
  });
};

const addKvSectionPages = (pages, title, rows) => {
  const filtered = filterKvRows(rows);
  if (!filtered.length) return;
  const chunks = paginateChunks(filtered, PAGINATION.kvFirst, PAGINATION.kvCont);
  chunks.forEach((chunkRows, i) => {
    pages.push({
      isFirstPage: false,
      isContinuation: i > 0,
      sectionTitle: i === 0 ? title : `${title} (Continued)`,
      blocks: [
        { type: 'kv-table', title: i === 0 ? title : `${title} (Continued)`, rows: chunkRows },
      ],
    });
  });
};

const addListSectionPages = (pages, title, items) => {
  if (!items.length) return;
  const chunks = paginateChunks(items, PAGINATION.listFirst, PAGINATION.listCont);
  chunks.forEach((chunkItems, i) => {
    pages.push({
      isFirstPage: false,
      isContinuation: i > 0,
      sectionTitle: i === 0 ? title : `${title} (Continued)`,
      blocks: [
        {
          type: 'list',
          title: i === 0 ? title : `${title} (Continued)`,
          items: chunkItems,
        },
      ],
    });
  });
};

const addTextBlockPage = (pages, title, content) => {
  if (!content?.trim()) return;
  pages.push({
    isFirstPage: false,
    isContinuation: false,
    sectionTitle: title,
    blocks: [{ type: 'text', title, content }],
  });
};

/**
 * Compute SBC summary rows from sbcDetails input data.
 *
 * For each entry the following are calculated:
 *   1. Corrected N (N_corr) — field N capped at 50, then overburden / dilatancy
 *      corrections applied per IS:2131 / IS:6403.
 *   2. SBC – Shear Criteria (kN/m²) — Terzaghi's general bearing capacity with
 *      Meyerhof's N-factors derived from φ estimated via Peck's correlation,
 *      FOS = 3.
 *   3. Allowable BC for 25 mm settlement (kN/m²) — IS:8009 / Teng's formula.
 *   4. Recommended SBC = min(shear, settlement).
 *
 * Assumptions:
 *   γ (unit weight of soil) = 18 kN/m³
 *   c (cohesion) = 0 (granular soil, SPT-based)
 *   Groundwater table assumed deep (no GWT correction applied here).
 */
const formatDimNumber = (val) => {
  const rounded = Math.round(val * 100) / 100;
  if (Math.abs(rounded * 10 - Math.round(rounded * 10)) < 1e-6) {
    return rounded.toFixed(1);
  }
  return rounded.toFixed(2).replace(/0$/, '');
};

const formatDepthNumber = (val) => {
  const rounded = Math.round(val * 100) / 100;
  if (Math.abs(rounded * 10 - Math.round(rounded * 10)) < 1e-6) {
    return rounded.toFixed(1);
  }
  return rounded.toFixed(2);
};

export const extractSbcDimensions = (entry = {}) => {
  const parsePos = (v) => {
    if (v === null || v === undefined || v === '' || v === '-') return null;
    const n = parseFloat(v);
    return !isNaN(n) && n > 0 ? n : null;
  };
  const bRaw = parsePos(entry.sbcB) ?? parsePos(entry.widthB) ?? parsePos(entry.width);
  const lRaw = parsePos(entry.sbcL) ?? parsePos(entry.lengthL) ?? parsePos(entry.footingLength);
  const shape = String(entry.sbcShape || entry.shapeOfFooting || '')
    .trim()
    .toLowerCase();

  let bVal;
  let lVal;
  if (bRaw !== null) {
    bVal = bRaw;
    if (shape === 'square' || shape === 'circle') {
      lVal = bRaw;
    } else if (shape === 'strip') {
      lVal = lRaw !== null ? lRaw : 100 * bRaw;
    } else {
      lVal = lRaw !== null ? lRaw : bRaw;
    }
  } else if (lRaw !== null) {
    bVal = lRaw;
    lVal = lRaw;
  } else {
    bVal = 2.0;
    lVal = 2.0;
  }

  const roundedL = Math.round(lVal * 100) / 100;
  const roundedB = Math.round(bVal * 100) / 100;
  return {
    L: roundedL,
    B: roundedB,
    dimKey: `${roundedL.toFixed(2)}x${roundedB.toFixed(2)}`,
    dimLabel: `${formatDimNumber(roundedL)} m × ${formatDimNumber(roundedB)} m`,
  };
};

export const isRockSbcEntry = (entry = {}, strataStr = '') => {
  const ft = String(entry.foundationType || '')
    .trim()
    .toLowerCase();
  if (ft === 'rock') return true;
  if (ft === 'soil') return false;

  const hasVal = (k) => entry[k] !== null && entry[k] !== undefined && entry[k] !== '' && entry[k] !== '-';
  const rockKeys = ['rockType', 'rockTypeNj', 'qc', 'pli', 'rmrUCS', 'coreLength', 'depthTop', 'depthBottom'];
  const soilKeys = ['sbcB', 'sbcL', 'sbcD', 'sbcN', 'sbcPhi', 'sbcC', 'sbcShape'];
  if (rockKeys.some(hasVal) && !soilKeys.some(hasVal)) return true;

  const sLow = String(strataStr || '')
    .trim()
    .toLowerCase();
  if (sLow.includes('rock') && !sLow.includes('sdwr') && !sLow.includes('disintegrated')) {
    const hasN = hasVal('sbcN') || hasVal('fieldNValue');
    const hasQa = hasVal('computedQa') || hasVal('allowableBearingCapacity');
    if (!hasN && !hasQa) return true;
  }
  return false;
};

export const computeSbcSummaryRows = (
  sbcDetails,
  boreholeLogs,
  structureTypes = [],
  locations = [],
  rlValuesNote = ''
) => {
  if (!sbcDetails || !sbcDetails.length) return { format: 'empty', rows: [] };

  if (sbcDetails[0] && !Array.isArray(sbcDetails[0])) {
    return { format: 'unified', rows: sbcDetails };
  }

  // Helper: find the soil type (strata) at a given depth from the borehole log layers
  const strataAtDepth = (bhIdx, depth) => {
    const logs = (boreholeLogs || [])[bhIdx] || [];
    if (!logs.length || depth <= 0) return null;
    // Find the layer that contains depth (fromDepth < depth <= toDepth)
    const layer = logs.find((row) => {
      const from = parseFloat(row.fromDepth ?? 0);
      const to = parseFloat(row.toDepth ?? row.depth);
      return !isNaN(from) && !isNaN(to) && depth > from && depth <= to;
    });
    if (layer) return layer.soilType || null;
    // If depth exceeds all layers, use the last layer
    const last = logs[logs.length - 1];
    return last?.soilType || null;
  };

  const rows = [];
  let sNo = 1;

  (sbcDetails || []).forEach((levelRows, bhIdx) => {
    const bhLabel = `BH-${String(bhIdx + 1).padStart(2, '0')}`;

    const bhStructVal = String(structureTypes?.[bhIdx] ?? '').trim();
    const bhLocVal = String(locations?.[bhIdx] ?? '').trim();
    let defaultStructure = '';
    if (bhStructVal && bhLocVal) {
      defaultStructure =
        bhLocVal.toLowerCase() === bhStructVal.toLowerCase()
          ? bhStructVal
          : `${bhStructVal} / ${bhLocVal}`;
    } else {
      defaultStructure = bhStructVal || bhLocVal;
    }

    // Resolve borehole default RL (if entered on the first row)
    let defaultBhRL = NaN;
    for (const rawEntry of levelRows || []) {
      const parsed = parseFloat(rawEntry?.boreholeRL ?? rawEntry?.groundLevelRL);
      if (!isNaN(parsed)) {
        defaultBhRL = parsed;
        break;
      }
    }

    (levelRows || []).filter(rowHasData).forEach((entry, entryIndex) => {
      const Df = parseFloat(entry.sbcD ?? entry.df ?? entry.depthFromGL ?? entry.depth ?? entry.depthTop) || 0;
      const strataFromLog = strataAtDepth(bhIdx, Df);
      let strata = entry.strata || strataFromLog || '';
      const isRock = isRockSbcEntry(entry, strata);
      if (isRock && (!strata || strata.toLowerCase() === 'soil')) {
        strata = entry.rockType || 'Rock';
      }
      if (!strata) strata = '-';

      const { L, B, dimKey, dimLabel } = extractSbcDimensions(entry);
      const shape = entry.sbcShape || entry.shapeOfFooting || (isRock ? 'Square' : 'Rectangle');
      const allowSettlementMm =
        String(entry.sbcFootingType || '').trim().toLowerCase() === 'raft' ? 50 : 25;

      const rawN = entry.sbcN ?? entry.fieldNValue;
      const N_display =
        rawN !== null && rawN !== undefined && rawN !== ''
          ? !isNaN(parseFloat(rawN))
            ? Math.round(parseFloat(rawN))
            : rawN
          : entry.computedNR != null
            ? Number(entry.computedNR).toFixed(2)
            : 50;

      // ── Use pre-computed values saved by GeotechSoilSbcDetails / GeotechRockSbcDetails ──
      const sbc_shear =
        entry.computedQs != null && entry.computedQs !== ''
          ? Number(entry.computedQs).toFixed(1)
          : entry.sbc != null && entry.sbc !== ''
            ? Number(entry.sbc).toFixed(1)
            : null;

      const qa_settlement =
        entry.computedQa != null && entry.computedQa !== ''
          ? Number(entry.computedQa).toFixed(1)
          : entry.allowableBearingCapacity != null && entry.allowableBearingCapacity !== ''
            ? Number(entry.allowableBearingCapacity).toFixed(1)
            : null;

      const recommended =
        entry.computedRecommendedSbc != null && entry.computedRecommendedSbc !== ''
          ? Math.round(Number(entry.computedRecommendedSbc) / 5) * 5
          : isRock
            ? sbc_shear != null
              ? Math.round(Number(sbc_shear) / 5) * 5
              : null
            : sbc_shear != null && qa_settlement != null
              ? Math.round(Math.min(Number(sbc_shear), Number(qa_settlement)) / 5) * 5
              : null;

      // ── Foundation RL ────────────────────────────────────────────────────
      const entryRL = parseFloat(entry.boreholeRL ?? entry.groundLevelRL);
      const effectiveRL = !isNaN(entryRL)
        ? entryRL
        : !isNaN(defaultBhRL)
          ? defaultBhRL
          : rlValuesNote !== 'R.L. Values are provided as furnished by the client.'
            ? 100
            : NaN;
      const foundationRL = !isNaN(effectiveRL) && Df > 0 ? effectiveRL - Df : null;

      // ── Structure / Location ─────────────────────────────────────────────
      const structure =
        entry.structure || entry.sbcStructure || entry.sbcLocation || defaultStructure || '';

      rows.push({
        sNo: sNo++,
        structure,
        chainage: entry.chainage || '',
        bhLabel,
        bhIdx,
        entryIndex,
        isRock,
        depthNum: Df,
        depthFromGL: Df > 0 ? formatDepthNumber(Df) : '-',
        foundationRL: foundationRL !== null ? foundationRL.toFixed(3) : '-',
        strata,
        nCorr: isRock ? '-' : `N=${N_display}`,
        sbcShear: sbc_shear ?? '-',
        qaSettlement: isRock ? '-' : (qa_settlement ?? '-'),
        recommended: recommended ?? '-',
        width: B,
        footingLength: L,
        dimKey,
        dimLabel,
        shapeOfFooting: shape,
        allowSettlementMm,
      });
    });
  });

  return { format: 'legacy', rows };
};

/**
 * Build paginated A4 pages for the geotechnical report preview.
 */
export const buildReportPages = (formData) => {
  const data = normalizeReportData(formData);
  const pages = [];

  const firstBlocks = [{ type: 'project-details', data }];
  const isCodeChunks = paginateChunks(data.isCodes, PAGINATION.kvFirst, PAGINATION.kvCont);

  pages.push({
    isFirstPage: true,
    isContinuation: false,
    sectionTitle: null,
    blocks: firstBlocks,
  });

  // IS Codes on its own page(s), immediately after the cover/project-details page
  for (let i = 0; i < isCodeChunks.length; i++) {
    pages.push({
      isFirstPage: false,
      isContinuation: i > 0,
      sectionTitle: i === 0 ? 'IS Codes' : 'IS Codes (Continued)',
      blocks: [
        {
          type: 'kv-table',
          title: i === 0 ? 'IS Codes' : 'IS Codes (Continued)',
          rows: isCodeChunks[i],
        },
      ],
    });
  }

  pages.push({
    isFirstPage: false,
    isContinuation: false,
    sectionTitle: 'Geotechnical Exploration',
    blocks: [{ type: 'geotechnical-exploration', data }],
  });

  // Total number of boreholes based on all inputs
  const totalBoreholesCount = Math.max(
    data.boreholeLogs?.length || 0,
    data.subSoilProfile?.length || 0,
    data.sbcDetails?.length || 0,
    data.maxDepths?.length || 0,
    1
  );

  // One Sub-Soil Profile page per borehole (before Bore Log Data Sheets)
  for (let i = 0; i < totalBoreholesCount; i++) {
    const levelLogs = data.boreholeLogs?.[i] || [];
    const subProfileLogs = data.subSoilProfile?.[i] || [];
    pages.push({
      isFirstPage: false,
      isContinuation: false,
      sectionTitle: `Sub-Soil Profile – BH-${String(i + 1).padStart(2, '0')}`,
      blocks: [
        {
          type: 'sub-profile-analysis',
          boreholeIndex: i,
          boreholeNumber: i + 1,
          logs: levelLogs,
          subProfileLogs,
          location: data.siteAddress || data.siteName || '',
          methodOfBoring: data.methodOfBoring || '',
        },
      ],
    });
  }

  // One Bore Log Data Sheet page per borehole
  for (let i = 0; i < totalBoreholesCount; i++) {
    const levelLogs = data.boreholeLogs?.[i] || [];
    const boreholeRL = data.sbcDetails?.[i]?.[0]?.boreholeRL ?? '';
    pages.push({
      isFirstPage: false,
      isContinuation: false,
      sectionTitle: `Bore Log Data Sheet – BH-${String(i + 1).padStart(2, '0')}`,
      blocks: [
        {
          type: 'borehole-log-sheet',
          boreholeIndex: i,
          boreholeNumber: i + 1,
          logs: levelLogs,
          maxDepth: data.maxDepths?.[i] ?? '',
          latitude: data.latitudes?.[i] ?? '',
          longitude: data.longitudes?.[i] ?? '',
          startDate: data.startDates?.[i] ?? '',
          completionDate: data.completionDates?.[i] ?? '',
          gwt: data.gwtValues?.[i] ?? '',
          surveyDate: data.surveyDate || '',
          projectName: data.projectName || data.projectDetails || '',
          location: data.siteAddress || data.siteName || '',
          methodOfBoring: data.methodOfBoring || '',
          boreholeRL,
        },
      ],
    });
  }

  addKvSectionPages(pages, 'Survey Report', data.surveyReport);
  if (data.surveyReportNote) {
    addTextBlockPage(pages, 'Survey Report Note', data.surveyReportNote);
  }

  pages.push({
    isFirstPage: false,
    isContinuation: false,
    sectionTitle: 'Particle Size Distribution Curve',
    blocks: [{ type: 'particle-size-distribution-curve', data }],
  });

  // Topographic 3D Surface Plot — only when there are ≥2 boreholes with depth data
  const boreholeDepthMatrix = (data.boreholeLogs || []).map((logs) =>
    (logs || []).map((row) => parseFloat(row.toDepth || row.depth)).filter((d) => !isNaN(d))
  );
  let hasEnoughData = boreholeDepthMatrix.some((depths) => depths.length > 0);
  hasEnoughData = false; // temporary. Add it back later if needed
  if (hasEnoughData) {
    pages.push({
      isFirstPage: false,
      isContinuation: false,
      sectionTitle: 'Topographic 3D Surface Plot',
      blocks: [
        {
          type: 'topographic-3d-surface',
          data: {
            boreholeLogs: data.boreholeLogs,
            maxDepths: data.maxDepths,
            latitudes: data.latitudes,
            longitudes: data.longitudes,
            projectName: data.projectName || data.projectDetails || '',
          },
        },
      ],
    });
  }

  // SBC Summary page — computed from sbcDetails input
  const sbcSummaryResult = computeSbcSummaryRows(
    data.sbcDetails,
    data.boreholeLogs,
    data.structureTypes,
    data.locations,
    data.rlValuesNote
  );
  if (sbcSummaryResult.rows && sbcSummaryResult.rows.length > 0) {
    pages.push({
      isFirstPage: false,
      isContinuation: false,
      sectionTitle: 'Summary of Safe Bearing Capacity',
      blocks: [
        {
          type: 'sbc-summary',
          rows: sbcSummaryResult.rows,
          format: sbcSummaryResult.format,
          rlValuesNote: data.rlValuesNote,
          projectName: data.projectName || data.projectDetails || '',
          siteAddress: data.siteAddress || data.siteName || '',
        },
      ],
    });
  }

  data.directShearResults.forEach((levelRows, i) => {
    addTableSectionPages(
      pages,
      data.directShearResults.length > 1
        ? `Direct Shear – Level ${i + 1}`
        : 'Direct Shear Test Results',
      [
        { key: 'depth', label: 'Depth' },
        { key: 'shearBoxSize', label: 'Box Size' },
        { key: 'cValue', label: 'C' },
        { key: 'phiValue', label: 'Φ' },
        { key: 'stresses', label: 'Stress Readings' },
      ],
      flattenDirectShearRows(levelRows),
      (row, col) => formatDisplayValue(row[col.key])
    );
  });

  const chemRows = flattenChemicalRows(data.chemicalAnalysis);
  if (chemRows.length) {
    addTableSectionPages(
      pages,
      'Chemical Analysis',
      [
        { key: 'sample', label: 'Parameter' },
        { key: 'phValue', label: 'Value / pH' },
        { key: 'sulphates', label: 'Sulphates' },
        { key: 'chlorides', label: 'Chlorides' },
      ],
      chemRows,
      (row, col) => formatDisplayValue(row[col.key])
    );
  }

  data.pointLoadStrength.forEach((levelRows, i) => {
    addTableSectionPages(
      pages,
      data.pointLoadStrength.length > 1
        ? `Point Load Strength – Level ${i + 1}`
        : 'Point Load Strength',
      [
        { key: 'depth', label: 'Depth' },
        { key: 'loadAtFailure', label: 'Load' },
        { key: 'd50', label: 'D50' },
        { key: 'd', label: 'D' },
        { key: 'ucs', label: 'UCS' },
      ],
      flattenPointLoadRows(levelRows),
      (row, col) => formatDisplayValue(row[col.key])
    );
  });

  data.pointLoadStrengthLump.forEach((levelRows, i) => {
    addTableSectionPages(
      pages,
      data.pointLoadStrengthLump.length > 1
        ? `Point Load (Lump) – Level ${i + 1}`
        : 'Point Load Strength (Lump)',
      [
        { key: 'depth', label: 'Depth' },
        { key: 'loadAtFailure', label: 'Load' },
        { key: 'd50', label: 'D50' },
        { key: 'd', label: 'D' },
        { key: 'w', label: 'W' },
        { key: 'ucs', label: 'UCS' },
      ],
      flattenPointLoadRows(levelRows, true),
      (row, col) => formatDisplayValue(row[col.key])
    );
  });

  (data.foundationRockFormations || []).forEach((formation, i) => {
    const rows = formation?.rows || formation;
    if (Array.isArray(rows) && rows.length) {
      addTableSectionPages(
        pages,
        data.foundationRockFormations.length > 1
          ? `Foundation Rock – Set ${i + 1}`
          : 'Foundation Rock Formations',
        ROCK_COLUMNS,
        rows,
        (row, col) => formatDisplayValue(row[col.key])
      );
    }
  });

  if (data.depthOfFoundation) {
    addTextBlockPage(pages, 'Depth of Foundation', data.depthOfFoundation);
  }

  addListSectionPages(pages, 'Conclusions', data.conclusions);
  if (data.recommendations) {
    addTextBlockPage(pages, 'Recommendations / Comments', data.recommendations);
  }

  if (data.sitePhotos.length) {
    const photoChunks = chunk(data.sitePhotos, 4);
    photoChunks.forEach((photos, i) => {
      pages.push({
        isFirstPage: false,
        isContinuation: i > 0,
        sectionTitle: i === 0 ? 'Site Photos' : 'Site Photos (Continued)',
        blocks: [
          {
            type: 'photos',
            title: i === 0 ? 'Site Photos' : 'Site Photos (Continued)',
            photos,
          },
        ],
      });
    });
  }

  if (pages.length === 0) {
    pages.push({
      isFirstPage: true,
      isContinuation: false,
      sectionTitle: null,
      blocks: [{ type: 'project-details', data }],
    });
  }

  return pages.map((page, index) => ({
    ...page,
    pageNumber: index + 1,
    totalPages: pages.length,
  }));
};
