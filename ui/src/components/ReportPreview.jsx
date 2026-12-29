import React, {
  forwardRef,
  useRef,
  useImperativeHandle,
  useMemo,
  useEffect,
  useState,
  Suspense,
} from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, Html, Text } from '@react-three/drei';
import { createPortal } from 'react-dom';
import { useReactToPrint } from 'react-to-print';
import { format } from 'date-fns';
import { safeFormatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { X, Printer, Download, ExternalLink, Loader2, AlertTriangle, RefreshCw } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import {
  buildReportPages,
  extractSbcDimensions,
  formatDisplayValue,
  formatKey,
  isRockSbcEntry,
} from '@/utils/reportPreviewUtils';
import { A4_PRINT_PAGE_STYLE } from '@/utils/a4PrintStyles';
import { useSettings } from '@/contexts/SettingsContext';
import { computeSoilSbcValues, computeRockSbcValues } from '@/utils/sbcCalculators';
import FoundationCrossSectionVisualisation from './admin/FoundationCrossSectionVisualisation';
import './ReportPreview.css';
import Chart from 'chart.js/auto';
import { calculateHydrometerAnalysis } from '@/utils/grainSizeCalculation';

const COMPANY_NAME = 'EDGE2 Engineering Solutions India Pvt. Ltd.';
const LOGO_SRC = `${import.meta.env.BASE_URL}edge2-logo.png`;

const CLAUSE_MAIN_STYLE = {
  fontFamily: '"Times New Roman", Times, serif',
  fontSize: '14pt',
  fontWeight: 'bold',
  color: '#29299b',
};

const CLAUSE_SUB_STYLE = {
  fontFamily: '"Times New Roman", Times, serif',
  fontSize: '12pt',
  fontWeight: 'bold',
  color: '#29299b',
};

const CLAUSE_SUB_SUB_STYLE = {
  fontFamily: '"Times New Roman", Times, serif',
  fontSize: '12pt',
  fontWeight: 'bold',
  fontStyle: 'italic',
  color: '#29299b',
};

const formatReportDate = (dateStr, fallback = '-') => {
  if (!dateStr) return fallback;
  const raw = String(dateStr).trim();
  if (!raw) return fallback;
  // Already dd/mm/yyyy or dd-mm-yyyy
  const dmyMatch = raw.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmyMatch) return `${dmyMatch[1]}/${dmyMatch[2]}/${dmyMatch[3]}`;
  // YYYY-MM-DD or YYYY/MM/DD (avoid timezone shifts)
  const ymdMatch = raw.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (ymdMatch) return `${ymdMatch[3]}/${ymdMatch[2]}/${ymdMatch[1]}`;
  try {
    const d = new Date(raw);
    if (isNaN(d.getTime())) return raw;
    return format(d, 'dd/MM/yyyy');
  } catch (e) {
    return raw;
  }
};

const ReportWatermark = () => (
  <div
    className="absolute inset-0 flex items-center justify-center pointer-events-none"
    style={{ transform: 'rotate(-55deg)', zIndex: 0 }}
  >
    <span
      style={{
        fontSize: '42pt',
        fontWeight: 700,
        color: 'rgba(0,0,0,0.02)',
        whiteSpace: 'nowrap',
      }}
    >
      {COMPANY_NAME}
    </span>
  </div>
);

const ReportFullHeader = ({ reportId, reportDate }) => (
  <div className="flex justify-between items-start gap-2 border-b border-gray-200 pb-4 mb-2 min-w-0 max-w-full overflow-hidden">
    <div className="w-[30%] min-w-0 shrink">
      <h3 className="text-lg font-bold text-gray-900 tracking-tight">GEOTECHNICAL REPORT</h3>
      <p className="text-gray-500 mt-1 text-xs break-all">
        {reportId ? `#${reportId}` : <span className="text-red-500 italic">Pending</span>}
      </p>
      <p className="text-gray-500 mt-1 text-xs">
        Date:{' '}
        {formatReportDate(reportDate, format(new Date(), 'dd/MM/yyyy'))}
      </p>
    </div>
    <div className="w-[70%] min-w-0 shrink flex items-center gap-2 text-right">
      <div className="text-right min-w-0 flex-1">
        <h2 className="font-bold text-lg text-gray-900">{COMPANY_NAME}</h2>
        <p className="text-gray-600 text-xs">Shivaganga Arcade, B35/130, 6th Cross, 6th Block,</p>
        <p className="text-gray-600 text-xs">Vishweshwaraiah Layout, Ullal Upanagar,</p>
        <p className="text-gray-600 text-xs">Bangalore - 560056, Karnataka</p>
        <p className="text-gray-600 text-xs">
          <span className="font-bold">PAN:</span> AACCE1702A,{' '}
          <span className="font-bold">GSTIN:</span> 29AACCE1702A1ZD
        </p>
        <p className="text-gray-600 text-xs">
          <span className="font-bold">Phone:</span> 09448377127 / 09880973810 / 080-50056086
        </p>
        <p className="text-gray-600 text-xs flex justify-end gap-4">
          <span>
            <span className="font-bold">Email:</span> info@edge2.in
          </span>
          <span>
            <span className="font-bold">Website:</span> https://edge2.in
          </span>
        </p>
      </div>
      <img src={LOGO_SRC} alt="EDGE2 Logo" className="w-16 h-16 object-contain flex-shrink-0" />
    </div>
  </div>
);

const ReportContinuedHeader = ({ title }) => (
  <div className="border-b border-gray-200 pb-2 mb-3">
    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide">
      Geotechnical Report — {title}
    </h3>
  </div>
);

const Edge2Stamp = () => (
  <div
    className="absolute bottom-4 right-4 pointer-events-none opacity-80"
    style={{ transform: 'rotate(-5deg)', zIndex: 10 }}
  >
    <svg width="100" height="100" viewBox="0 0 100 100" className="text-blue-700/80">
      <circle
        cx="50"
        cy="50"
        r="46"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeDasharray="3 1"
      />
      <circle cx="50" cy="50" r="34" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path id="stamp-text-path-1" d="M 12 50 A 38 38 0 0 1 88 50" fill="none" />
      <path id="stamp-text-path-2" d="M 88 50 A 38 38 0 0 1 12 50" fill="none" />

      <text fontFamily="monospace" fontSize="6.5" fontWeight="bold" fill="currentColor">
        <textPath href="#stamp-text-path-1" startOffset="50%" textAnchor="middle">
          EDGE2 ENGINEERING SOLUTIONS
        </textPath>
      </text>
      <text fontFamily="monospace" fontSize="6.5" fontWeight="bold" fill="currentColor">
        <textPath href="#stamp-text-path-2" startOffset="50%" textAnchor="middle">
          INDIA PRIVATE LIMITED
        </textPath>
      </text>

      <circle cx="50" cy="50" r="2" fill="currentColor" />
      <text
        x="50"
        y="47"
        fontFamily="monospace"
        fontSize="6"
        fontWeight="bold"
        textAnchor="middle"
        fill="currentColor"
      >
        BANGALORE
      </text>
      <text
        x="50"
        y="57"
        fontFamily="monospace"
        fontSize="6.5"
        fontWeight="bold"
        textAnchor="middle"
        fill="currentColor"
      >
        560056
      </text>
    </svg>
  </div>
);

const ContentPageHeader = () => (
  <div
    className="content-page-header"
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '10px',
      borderBottom: '2px solid #1e3a8a',
      paddingTop: '16px',
      paddingBottom: '8px',
      marginBottom: '16px',
      width: '100%',
      marginTop: '-15px',
      position: 'relative',
      zIndex: 20,
    }}
  >
    <img
      src={LOGO_SRC}
      alt="EDGE2 Logo"
      // width={72}
      height={20}
      style={{
        // width: "72px",
        height: '20px',
        // minWidth: "72px",
        // maxWidth: "72px",
        // minHeight: "20px",
        // maxHeight: "20px",
        objectFit: 'contain',
        display: 'block',
      }}
    />

    <h3
      style={{
        fontSize: '14px',
        fontWeight: 900,
        letterSpacing: '1px',
        textTransform: 'uppercase',
        color: '#172554',
        margin: 0,
      }}
    >
      Edge2 Engineering Solutions India Private Limited
    </h3>
  </div>
);

const ProjectDetailsBlock = ({ data }) => {
  const safeFormatDate = (dateStr) => formatReportDate(dateStr, '-');

  const getBoreholeMaxDepth = (bh, idx) => {
    const enteredDepth = data.maxDepths?.[idx];
    if (enteredDepth != null && String(enteredDepth).trim() !== '') return enteredDepth;

    const bhLogs = bh || [];
    const subLogs = data.subSoilProfile?.[idx] || [];
    const allRows = [...bhLogs, ...subLogs];

    const numericDepths = [];
    allRows.forEach((row) => {
      const dVal = row.toDepth || row.depth || row.to;
      if (dVal != null) {
        const parts = String(dVal).split('-').map((s) => parseFloat(s.trim()));
        parts.forEach((p) => {
          if (!isNaN(p) && p > 0) numericDepths.push(p);
        });
      }
    });

    if (numericDepths.length > 0) {
      return Math.max(...numericDepths).toFixed(2);
    }
    return '-';
  };

  const numBoreholes = Math.max(
    data.boreholeLogs?.length || 0,
    data.subSoilProfile?.length || 0,
    data.sbcDetails?.length || 0,
    data.maxDepths?.length || 0,
    1
  );

  const boreholeList = Array.from({ length: numBoreholes }, (_, idx) => data.boreholeLogs?.[idx] || []);

  return (
    <div className="relative pb-24 text-left">
      {/* 1.0 INTRODUCTION */}
      <div className="mb-6">
        <h3 className="uppercase tracking-wide mb-2" style={CLAUSE_MAIN_STYLE}>
          1.0 INTRODUCTION
        </h3>
        <p className="text-xs text-gray-800 leading-relaxed text-justify">
          M/s. <strong className="text-gray-900">{data.client || 'Client Name'}</strong> entrusted
          Geotechnical investigation work to M/s.{' '}
          <strong className="text-gray-900">
            Edge2 Engineering Solutions India Private Limited
          </strong>{' '}
          for the proposed Geotechnical Investigation for &ldquo;
          <strong className="text-gray-900">
            {data.projectName || data.projectDetails || 'Proposed Construction'}
          </strong>
          &rdquo; at the site{' '}
          <strong className="text-gray-900">
            {data.siteAddress || data.location || 'Site Location'}
          </strong>
          . The purpose of this investigation is to determine the surface conditions, subsurface
          conditions, groundwater table levels and collect representative soil/rock and water
          samples for testing of physical and mechanical properties. Based on this field and
          laboratory test results, the properties of soil available at site are concluded. This
          report includes all relevant field and laboratory test data, as well as the conclusions
          derived from their analysis.
        </p>
      </div>

      {/* 2.0 SITE DETAILS */}
      <div className="mb-6">
        <h3 className="uppercase tracking-wide mb-2" style={CLAUSE_MAIN_STYLE}>
          2.0 SITE DETAILS
        </h3>
        <p className="text-xs text-gray-800 leading-relaxed mb-3">
          The site information observed during the investigation are summarized below for reference.
        </p>
        <h4 className="mb-2" style={CLAUSE_SUB_STYLE}>
          2.1 Details of Boreholes:
        </h4>

        <table className="w-full text-[10px] border-collapse border border-gray-400 text-center">
          <thead>
            <tr className="bg-[#f3f4f6] border-b border-gray-400">
              <th
                className="border border-gray-400 px-1 py-1.5 font-bold text-gray-900 align-middle w-[5%]"
                rowSpan="2"
              >
                S. No
              </th>
              <th
                className="border border-gray-400 px-1 py-1.5 font-bold text-gray-900 align-middle w-[10%]"
                rowSpan="2"
              >
                Borehole No.
              </th>
              <th
                className="border border-gray-400 px-1 py-1.5 font-bold text-gray-900 align-middle w-[25%]"
                rowSpan="2"
              >
                Type of Structure/ Location
              </th>
              <th
                className="border border-gray-400 px-1 py-1.5 font-bold text-gray-900 align-middle w-[12%]"
                rowSpan="2"
              >
                *Borehole R.L (m)
              </th>
              <th
                className="border border-gray-400 px-1 py-1.5 font-bold text-gray-900 align-middle w-[15%]"
                rowSpan="2"
              >
                Max. Depth of Exploration (m)
              </th>
              <th
                className="border border-gray-400 px-1 py-1.5 font-bold text-gray-900 w-[20%]"
                colSpan="2"
              >
                Co-ordinates
              </th>
              <th
                className="border border-gray-400 px-1 py-1.5 font-bold text-gray-900 align-middle w-[10%]"
                rowSpan="2"
              >
                Start Date
              </th>
              <th
                className="border border-gray-400 px-1 py-1.5 font-bold text-gray-900 align-middle w-[10%]"
                rowSpan="2"
              >
                Completion Date
              </th>
            </tr>
            <tr className="bg-[#f3f4f6] border-b border-gray-400">
              <th className="border border-gray-400 px-1 py-1 font-bold text-gray-900">
                Latitude (°)
              </th>
              <th className="border border-gray-400 px-1 py-1 font-bold text-gray-900">
                Longitude (°)
              </th>
            </tr>
          </thead>
          <tbody>
            {boreholeList.map((bh, idx) => (
              <tr key={idx} className="border-b border-gray-300">
                <td className="border border-gray-400 px-1 py-1 text-gray-800">{idx + 1}</td>
                <td className="border border-gray-400 px-1 py-1 font-semibold text-gray-900">
                  BH-{String(idx + 1).padStart(2, '0')}
                </td>
                <td className="border border-gray-400 px-2 py-1 text-gray-800 text-xs align-middle">
                  {(() => {
                    const st = String(data.structureTypes?.[idx] ?? '').trim();
                    const loc = String(data.locations?.[idx] ?? '').trim();
                    if (st && loc) {
                      return st.toLowerCase() === loc.toLowerCase() ? st : `${st} / ${loc}`;
                    }
                    if (st || loc) return st || loc;
                    const proj = data.projectName || data.projectDetails || 'Project Site';
                    const siteLoc = String(data.siteAddress || data.location || '')
                      .split(',')[0]
                      .trim();
                    return siteLoc ? `${proj} / ${siteLoc}` : proj;
                  })()}
                </td>
                <td className="border border-gray-400 px-1 py-1 text-gray-800">
                  {data.sbcDetails?.[idx]?.[0]?.boreholeRL
                    ? Number(data.sbcDetails[idx][0].boreholeRL).toFixed(3)
                    : '100.000'}
                </td>
                <td className="border border-gray-400 px-1 py-1 text-gray-800">
                  {getBoreholeMaxDepth(bh, idx)}
                </td>
                <td className="border border-gray-400 px-1 py-1 text-gray-800">
                  {data.latitudes && data.latitudes[idx] != null && data.latitudes[idx] !== ''
                    ? data.latitudes[idx]
                    : data.latitude || '-'}
                </td>
                <td className="border border-gray-400 px-1 py-1 text-gray-800">
                  {data.longitudes && data.longitudes[idx] != null && data.longitudes[idx] !== ''
                    ? data.longitudes[idx]
                    : data.longitude || '-'}
                </td>
                <td className="border border-gray-400 px-1 py-1 text-gray-800">
                  {safeFormatDate(data.startDates?.[idx] || data.surveyDate)}
                </td>
                <td className="border border-gray-400 px-1 py-1 text-gray-800">
                  {safeFormatDate(data.completionDates?.[idx] || data.surveyDate)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[9px] text-gray-500 mt-1 italic">
          *
          {data.rlValuesNote
            ? `Borehole R.L. values — ${data.rlValuesNote}`
            : 'Borehole R.L values are assumed as 100.000m'}
        </p>
      </div>

      {/* 3.0 SCOPE OF PRESENT WORK */}
      <div className="mb-6">
        <h3 className="uppercase tracking-wide mb-2" style={CLAUSE_MAIN_STYLE}>
          3.0 SCOPE OF PRESENT WORK
        </h3>
        <p className="text-xs text-gray-800 leading-relaxed mb-2">
          As per client requirement, {numBoreholes} No's of boreholes were proposed for soil
          investigation.
        </p>
        <p className="text-xs text-gray-800 leading-relaxed mb-2">
          To achieve the above objectives, the scope includes the following:
        </p>
        <ul className="list-disc list-inside space-y-1.5 text-xs text-gray-800 pl-2">
          <li className="leading-relaxed pl-1">
            Mobilization of equipment to site and demobilization of the same on completion of work.
          </li>
          <li className="leading-relaxed pl-1">
            Drilling {numBoreholes} no. of boreholes as per client requirement.
          </li>
          <li className="leading-relaxed pl-1">
            Conducting standard penetration test at 1.0/1.5 m depth intervals.
          </li>
          <li className="leading-relaxed pl-1">
            Collecting disturbed and undisturbed soil samples wherever possible.
          </li>
          <li className="leading-relaxed pl-1">
            Observation of the water table, location coordinates.
          </li>
          <li className="leading-relaxed pl-1">
            To ascertain the sub-soil strata and ground topography.
          </li>
          <li className="leading-relaxed pl-1">
            Carry out laboratory testing on collected samples.
          </li>
          <li className="leading-relaxed pl-1">To arrive at safe bearing capacity.</li>
          <li className="leading-relaxed pl-1">
            To recommend any risks mitigations for foundation system.
          </li>
        </ul>
      </div>

      <Edge2Stamp />
    </div>
  );
};

const GeotechnicalExplorationBlock = ({ data }) => {
  const numBoreholes = Math.max(
    data.boreholeLogs?.length || 0,
    data.subSoilProfile?.length || 0,
    data.sbcDetails?.length || 0,
    data.maxDepths?.length || 0,
    1
  );
  return (
    <div className="mb-6">
      <h3 className="uppercase tracking-wide mb-2" style={CLAUSE_MAIN_STYLE}>
        4.0 GEOTECHNICAL EXPLORATION
      </h3>

      <h4 className="mb-2" style={CLAUSE_SUB_STYLE}>
        4.1 Field Investigation
      </h4>
      <p className="text-xs text-gray-800 leading-relaxed mb-2">
        Geotechnical investigation was conducted to obtain subsurface stratification in the “The
        Construction Residential Building (G+3) at Site No.201, Residential Layout, “Northern
        Boulevard” , Sy No.323 & 324, at Aluru Duddanahalli Village, Kundana Hobli, Devanahalli
        Taluk, Bangalore. and to collect soil, rock and ground water samples for laboratory testing
        to arrive at geotechnical design parameters.
      </p>
      <p className="text-xs text-gray-800 leading-relaxed mb-2">
        Erecting and setting up of boring rig: at each borehole location, as per the Client’s
        location plan, Manual auger system is shifted, assembled and erected.
      </p>
      <p className="text-xs text-gray-800 leading-relaxed mb-2">
        <b>In –Situ Tests in Overburden</b>: Standard Penetration Tests are conducted in overburden.
        Disturbed soil samples are collected through split spoon sampler of SPT to determine the
        index properties from laboratory tests.
      </p>
      <p className="text-xs text-gray-800 leading-relaxed mb-2">
        <b>Standard Penetration Test</b>: SPT was conducted 1 m below ground level and was carried
        out at intervals of 1.5 m and at any change of material. Standard split spoon sampler
        attached to lower end of drill rods was driven in the boreholes by means of standard hammer
        of 63.50 kg falling freely from a height of 75 cm. The sampler was driven 45 cm as per
        specifications and number of blows required for each 15 cm penetration was recorded. The
        number of blows for the first 15 cm penetration was not considered as it is taken as seating
        drive. The number of blows for next 30 cm penetration was designated as SPT ‘N’ value.
        Wherever the total penetration was less than 45 cm, the number of blows & the depth
        penetrated is incorporated in respective bore logs. Disturbed Soil samples obtained from
        standard split spoon sampler were collected in polythene bags of suitable size. These
        samples were properly sealed, labelled, recorded and carefully transported to laboratory for
        testing. Based on SPT N values soil is classified for its denseness/consistency.
      </p>

      <p className="text-xs text-gray-800 leading-relaxed mb-2">
        <b>Drilling in Rock</b>: Once the hard stratum or rock surface was met, the size of the bore
        hole was reduced to NX size (76mm). The hard stratum or top of the rock surface was
        confirmed, either by the refusal from standard penetration test N value or due to resistance
        during the drilling operation. In this hard stratum, further work was carried out by using
        NX double core barrel with Diamond studded drill bits. The work was done as per IS:
        6926-1973. The maximum length of the drill (run) was maintained as 1.50m or 1.0m. At the end
        of each run the drill rod string with core barrel was extracted from the bore hole and core
        was recovered from the core barrel. Recovered rock cores were numbered and labelled serially
        and carefully transferred into good quality, sturdy, wooden core boxes and preserved. The
        core recovery percentage was recorded. Core Recovery percentage = (C.R. % = (Length of Core
        / Length of run) x 100). Rock Quality Designation (RQD) was also recorded. Rock Quality
        Designation (RQD) = (Total Length of core pieces of 100mm & above in Length / length of run)
        x 100). Core recovery percentage and RQD were computed for every drilled run based on the
        length of cores retrieved.
      </p>

      <h4 className="mb-2" style={CLAUSE_SUB_STYLE}>
        4.2 Laboratory Investigation
      </h4>
      <p className="text-xs text-gray-800 leading-relaxed mb-2">
        Collected soil/rock samples were transported to laboratory for further testing.
      </p>
      <p className="text-xs text-gray-800 leading-relaxed mb-2">
        Following laboratory tests were performed on collected samples:
      </p>
      <table className="w-full text-[9px] border-collapse border border-gray-400">
        <thead>
          <tr className="bg-[#f3f4f6]">
            <th
              className="border border-gray-400 px-1 py-1 font-bold text-gray-900 text-center"
              style={{ width: '8%' }}
            >
              Sl. No.
            </th>
            <th
              className="border border-gray-400 px-1 py-1 font-bold text-gray-900 text-left"
              style={{ width: '46%' }}
            >
              Test
            </th>
            <th
              className="border border-gray-400 px-1 py-1 font-bold text-gray-900 text-left"
              style={{ width: '46%' }}
            >
              Referenced IS Code
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td
              colSpan="3"
              className="border border-gray-400 px-1 py-1 text-center font-bold text-gray-900"
            >
              Soil
            </td>
          </tr>
          <tr>
            <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">1</td>
            <td className="border border-gray-400 px-1 py-1 text-gray-800">Water Content (WC)</td>
            <td className="border border-gray-400 px-1 py-1 text-gray-800">IS 2720-Part 2-1973</td>
          </tr>
          <tr>
            <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">2</td>
            <td className="border border-gray-400 px-1 py-1 text-gray-800">Specific Gravity (G)</td>
            <td className="border border-gray-400 px-1 py-1 text-gray-800">
              IS 2720 (Part 3/Sec 1): 1980
            </td>
          </tr>
          <tr>
            <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">3</td>
            <td className="border border-gray-400 px-1 py-1 text-gray-800">
              Grain Size Analysis (GSA)
            </td>
            <td className="border border-gray-400 px-1 py-1 text-gray-800">IS 2720-Part 4-1985</td>
          </tr>
          <tr>
            <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">4</td>
            <td className="border border-gray-400 px-1 py-1 text-gray-800">
              Atterberg Limits: Liquid Limit (LL), Plastic Limit (PL)
            </td>
            <td className="border border-gray-400 px-1 py-1 text-gray-800">IS 2720-Part 5-1985</td>
          </tr>
        </tbody>
      </table>
      <p className="text-xs text-gray-800 w-full ">
        *All test results have been compiled and are presented in the Annexure-II of this report.
      </p>
      <p className="text-xs text-gray-800 leading-relaxed mt-2">
        <b>Water Level Observation:</b> The depth of ground water table (G.W.T) was checked/
        measured in all {numBoreholes || 'two'} bore holes.{' '}
        <b>
          {(() => {
            const raw = (data.groundWaterTable || '').trim();
            if (!raw || ['not encountered', 'not found', 'nil', 'none', 'na', '-'].includes(raw.toLowerCase())) {
              return 'Ground water table was not encountered in any of the boreholes during the sampling activity.';
            }
            return raw;
          })()}
        </b>
      </p>
    </div>
  );
};

const SubProfileAnalysisTableBlock = ({ block }) => {
  const { boreholeNumber, logs = [], subProfileLogs = [], location, methodOfBoring } = block;
  const bhLabel = `BH-${String(boreholeNumber).padStart(2, '0')}`;

  const hasSubProfile =
    Array.isArray(subProfileLogs) &&
    subProfileLogs.length > 0 &&
    subProfileLogs.some((r) => r && (r.depth || r.description || r.soilType || r.toDepth));

  const displayRows = hasSubProfile ? subProfileLogs : logs;

  return (
    <div className="text-[9px] leading-tight">
      <div className="text-sm font-bold text-blue-800 uppercase tracking-wide mb-2">
        Sub-Soil Profile and Classification
      </div>
      <table className="w-full border-collapse border border-gray-400 text-[9px] text-center">
        <thead>
          <tr className="bg-[#f3f4f6]">
            <th
              colSpan="4"
              className="border border-gray-400 px-2 py-1.5 font-bold text-gray-900 text-left"
            >
              Borehole No: {bhLabel}
            </th>
            <th
              colSpan="4"
              className="border border-gray-400 px-2 py-1.5 font-bold text-gray-900 text-left"
            >
              Location: {location || 'NA'}
            </th>
          </tr>
          <tr className="bg-[#f3f4f6]">
            <th
              rowSpan="2"
              className="border border-gray-400 px-1 py-1 font-bold text-gray-900 align-middle"
              style={{ width: '5%' }}
            >
              S. No
            </th>
            <th
              colSpan="2"
              className="border border-gray-400 px-1 py-1 font-bold text-gray-900"
              style={{ width: '16%' }}
            >
              Depth (m)
            </th>
            <th
              rowSpan="2"
              className="border border-gray-400 px-1 py-1 font-bold text-gray-900 align-middle"
              style={{ width: '14%' }}
            >
              Layer Thickness (m)
            </th>
            <th
              rowSpan="2"
              className="border border-gray-400 px-1 py-1 font-bold text-gray-900 align-middle"
              style={{ width: '35%' }}
            >
              Strata Description
            </th>
            <th
              rowSpan="2"
              className="border border-gray-400 px-1 py-1 font-bold text-gray-900 align-middle"
              style={{ width: '10%' }}
            >
              N Value
            </th>
            <th
              rowSpan="2"
              className="border border-gray-400 px-1 py-1 font-bold text-gray-900 align-middle"
              style={{ width: '10%' }}
            >
              CR%
            </th>
            <th
              rowSpan="2"
              className="border border-gray-400 px-1 py-1 font-bold text-gray-900 align-middle"
              style={{ width: '10%' }}
            >
              RQD%
            </th>
          </tr>
          <tr className="bg-[#f3f4f6]">
            <th className="border border-gray-400 px-1 py-0.5 font-bold text-gray-900">From</th>
            <th className="border border-gray-400 px-1 py-0.5 font-bold text-gray-900">To</th>
          </tr>
        </thead>
        <tbody>
          {displayRows.length === 0 ? (
            <tr>
              <td
                colSpan="8"
                className="border border-gray-400 px-2 py-3 text-center text-gray-400 italic"
              >
                No sub-soil profile data recorded.
              </td>
            </tr>
          ) : (
            displayRows.map((row, idx) => {
              let fromDepth = row.fromDepth;
              let toDepth = row.toDepth || row.depth;

              if (row.depth && String(row.depth).includes('-')) {
                const parts = String(row.depth).split('-');
                if (!fromDepth) fromDepth = parts[0]?.trim();
                toDepth = parts[1]?.trim() || toDepth;
              }

              if (fromDepth == null || fromDepth === '') {
                fromDepth = idx === 0 ? '0.0' : displayRows[idx - 1]?.toDepth || displayRows[idx - 1]?.depth || '-';
              }

              const fromNum = parseFloat(fromDepth);
              const toNum = parseFloat(toDepth);
              const thickness =
                !isNaN(fromNum) && !isNaN(toNum) ? (toNum - fromNum).toFixed(1) : '-';
              const isDS = row.natureOfSampling === 'DS';
              const spt2n = Number(row.spt2);
              const spt3n = Number(row.spt3);
              const rawN =
                !isDS && row.natureOfSampling === 'SPT' && !isNaN(spt2n) && !isNaN(spt3n)
                  ? spt2n + spt3n
                  : (row.nValue || row.fieldNValue || row.n_value || null);
              const isRotary = methodOfBoring === 'Rotary Drilling';
              const nValueLimit = isRotary ? 100 : 50;
              const nValue = rawN === null || rawN === '-' ? '-' : Number(rawN) > nValueLimit ? `>${nValueLimit}` : rawN;
              const strata = row.description || row.strataDescription || row.soilType || '-';
              return (
                <tr key={idx} className="border-b border-gray-300">
                  <td className="border border-gray-400 px-1 py-1">{idx + 1}</td>
                  <td className="border border-gray-400 px-1 py-1">{fromDepth}</td>
                  <td className="border border-gray-400 px-1 py-1">{toDepth || '-'}</td>
                  <td className="border border-gray-400 px-1 py-1">{thickness}</td>
                  <td className="border border-gray-400 px-1 py-1 text-left">{strata}</td>
                  <td className="border border-gray-400 px-1 py-1">{nValue}</td>
                  <td className="border border-gray-400 px-1 py-1">{row.coreRecovery || row.cr || '-'}</td>
                  <td className="border border-gray-400 px-1 py-1">{row.rqd || '-'}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
};

const ParticleSizeDistributionCurveBlock = ({ block }) => {
  const chartRef = useRef(null);
  const chartInstance = useRef(null);

  const grainSizeAnalysis = block.data?.grainSizeAnalysis || [];

  const SIEVES = [
    { key: 'sieve0', label: '10mm', size: 10 },
    { key: 'sieve1', label: '4.75mm', size: 4.75 },
    { key: 'sieve2', label: '2.36mm', size: 2.36 },
    { key: 'sieve3', label: '2mm', size: 2 },
    { key: 'sieve4', label: '1.18mm', size: 1.18 },
    { key: 'sieve5', label: '0.60mm', size: 0.6 },
    { key: 'sieve6', label: '0.425mm', size: 0.425 },
    { key: 'sieve7', label: '0.30mm', size: 0.3 },
    { key: 'sieve8', label: '0.15mm', size: 0.15 },
    { key: 'sieve9', label: '0.075mm', size: 0.075 },
    { key: 'sieve10', label: 'Pan', size: null },
  ];

  // Compute derived values for each depth row in each borehole
  const computedData = useMemo(
    () =>
      grainSizeAnalysis.map((bh, bhIdx) =>
        (bh || []).map((d) => {
          const weights = SIEVES.map((s) => {
            const rawVal = d[s.key] ?? d[s.key?.replace('sieve', 'sieve_')] ?? d[s.label];
            const val = parseFloat(rawVal);
            return { ...s, wt: !isNaN(val) && val >= 0 ? val : 0 };
          });
          const sumRetained = weights.reduce((sum, s) => sum + s.wt, 0);
          const explicitTotal = parseFloat(d.totalWeight || d.total_weight || d.sampleWeight);
          const totalWt = !isNaN(explicitTotal) && explicitTotal > 0 ? explicitTotal : sumRetained;
          let cumWt = 0;
          const mappedSieves = weights.map((s) => {
            const pctRetained = totalWt > 0 ? (s.wt / totalWt) * 100 : 0;
            cumWt += s.wt;
            const cumPctRetained = totalWt > 0 ? (cumWt / totalWt) * 100 : 0;
            const finesPassing = 100 - cumPctRetained;
            return {
              label: s.label,
              size: s.size,
              wt: s.wt,
              pctRetained,
              cumPctRetained,
              finesPassing: Math.max(0, finesPassing),
            };
          });

          let hydrometerResult = null;
          let hydrometerPoints = [];
          if (d.hydrometerData && Array.isArray(d.hydrometerData.readings)) {
            const fines75 = mappedSieves.find((s) => s.size === 0.075)?.finesPassing || 0;
            const hydro = calculateHydrometerAnalysis({
              readings: d.hydrometerData.readings,
              sieveTotalWeight: totalWt,
              finesPassing75um: fines75,
              specificGravitySoil: d.hydrometerData.specificGravitySoil,
              drySampleWeight: d.hydrometerData.drySampleWeight,
            });
            hydrometerResult = hydro;
            hydrometerPoints = hydro.rows
              .filter((r) => typeof r.diaParticleD === 'number' && r.diaParticleD > 0 && typeof r.combinedPercentageFiner === 'number')
              .map((r) => ({ x: r.diaParticleD, y: parseFloat(r.combinedPercentageFiner.toFixed(2)) }));
          }

          return {
            depth: d.depth,
            bhIdx,
            sieves: mappedSieves,
            totalWt,
            hydrometerResult,
            hydrometerPoints,
          };
        })
      ),
    [grainSizeAnalysis]
  );

  useEffect(() => {
    if (chartInstance.current) chartInstance.current.destroy();
    if (!chartRef.current) return;
    const ctx = chartRef.current.getContext('2d');

    const colors = [
      '#ff6f00',
      '#00701a',
      '#00a3e0',
      '#b10dc9',
      '#ff4136',
      '#2ecc40',
      '#ff851b',
      '#7fdbff',
      '#f012be',
      '#869195',
    ];
    const pointStyles = [
      'rect',
      'diamond',
      'triangle',
      'crossRot',
      'cross',
      'line',
      'circle',
      'star',
      'rectRounded',
      'rectRot',
    ];
    const datasets = [];
    let colorIndex = 0;

    computedData.forEach((bh, bhIdx) => {
      bh.forEach((d) => {
        if (d.totalWt === 0) return;
        const dataPoints = [
          { x: 100, y: 100 },
          { x: 50, y: 100 },
          { x: 20, y: 100 },
        ];
        d.sieves.forEach((s) => {
          if (s.size !== null && s.size > 0) {
            dataPoints.push({ x: s.size, y: parseFloat(s.finesPassing.toFixed(2)) });
          }
        });
        if (d.hydrometerPoints && d.hydrometerPoints.length > 0) {
          dataPoints.push(...d.hydrometerPoints);
        }
        datasets.push({
          label: `BH-${bhIdx + 1} (${d.depth || '?'} m)`,
          data: dataPoints,
          borderColor: colors[colorIndex % colors.length],
          backgroundColor: colors[colorIndex % colors.length],
          pointStyle: pointStyles[colorIndex % pointStyles.length],
          tension: 0.1,
        });
        colorIndex++;
      });
    });

    chartInstance.current = new Chart(ctx, {
      type: 'line',
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            type: 'logarithmic',
            reverse: true,
            title: { display: true, text: 'PARTICLE SIZE (MM)', font: { weight: 'bold' } },
            min: 0.001,
            max: 100,
            grid: { color: '#ccc' },
          },
          y: {
            type: 'linear',
            title: { display: true, text: '% FINES PASSING', font: { weight: 'bold' } },
            min: 0,
            max: 100,
            ticks: { stepSize: 10 },
            grid: { color: '#ccc' },
          },
        },
        plugins: {
          legend: {
            position: 'right',
            labels: { usePointStyle: true, boxWidth: 10, font: { weight: 'bold' } },
          },
        },
      },
    });

    return () => {
      if (chartInstance.current) chartInstance.current.destroy();
    };
  }, [computedData]);

  const fmt = (v) => (typeof v === 'number' ? v.toFixed(2) : '-');

  return (
    <div className="mb-6">
      <h3 className="text-sm font-bold text-blue-800 uppercase tracking-wide mb-2">
        Particle Size Distribution Curve
      </h3>
      <div className="w-[90%] mx-auto bg-white p-4 rounded-lg mb-6" style={{ height: '320px', position: 'relative' }}>
        <canvas ref={chartRef} style={{ width: '100%', height: '100%' }}></canvas>
      </div>

      {computedData.map((bh, bhIdx) =>
        bh
          .filter((d) => d.totalWt > 0)
          .map((d, dIdx) => (
            <div key={`${bhIdx}-${dIdx}`} className="mb-5">
              <p className="text-[10px] font-semibold text-gray-700 mb-1">
                BH-{bhIdx + 1} — Depth: {d.depth || '?'} m &nbsp;|&nbsp; Total Weight:{' '}
                {d.totalWt.toFixed(2)} g
              </p>
              <table className="w-full text-[9px] border-collapse border border-gray-400">
                <thead>
                  <tr className="bg-[#f3f4f6]">
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                      Sieve No.
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                      Weight Retained (gms)
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                      % Weight Retained
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                      % Cumulative Weight Retained
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                      % Fines Passing
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {d.sieves.map((s, si) => (
                    <tr key={si} className="border-b border-gray-300">
                      <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                        {s.label}
                      </td>
                      <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                        {s.wt > 0 ? s.wt.toFixed(2) : '-'}
                      </td>
                      <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                        {s.wt > 0 ? fmt(s.pctRetained) : '-'}
                      </td>
                      <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                        {s.wt > 0 ? fmt(s.cumPctRetained) : '-'}
                      </td>
                      <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                        {s.size !== null ? fmt(s.finesPassing) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Hydrometer Analysis Table if present */}
              {d.hydrometerResult && d.hydrometerResult.hasData && (
                <div className="mt-4">
                  <p className="text-[10px] font-semibold text-emerald-800 mb-1">
                    Hydrometer Analysis & Stokes' Law Sedimentation (IS:2720 Part 4)
                  </p>
                  <table className="w-full text-[8.5px] border-collapse border border-gray-400 font-mono">
                    <thead>
                      <tr className="bg-[#ecfdf5]">
                        <th className="border border-gray-400 px-1 py-1 text-center font-bold">Time (min)</th>
                        <th className="border border-gray-400 px-1 py-1 text-center font-bold">Temp (°C)</th>
                        <th className="border border-gray-400 px-1 py-1 text-center font-bold">Obs. HM (Rh')</th>
                        <th className="border border-gray-400 px-1 py-1 text-center font-bold">Crctd Rh</th>
                        <th className="border border-gray-400 px-1 py-1 text-center font-bold">He (cm)</th>
                        <th className="border border-gray-400 px-1 py-1 text-center font-bold">Factor K</th>
                        <th className="border border-gray-400 px-1 py-1 text-center font-bold">Dia D (mm)</th>
                        <th className="border border-gray-400 px-1 py-1 text-center font-bold">% Finer N</th>
                        <th className="border border-gray-400 px-1 py-1 text-center font-bold">Combined % Finer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.hydrometerResult.rows
                        .filter((r) => r.rawReading !== '' && r.rawReading !== null)
                        .map((r, ri) => (
                          <tr key={ri} className="border-b border-gray-300 text-center">
                            <td className="border border-gray-400 px-1 py-0.5">{r.time}</td>
                            <td className="border border-gray-400 px-1 py-0.5">{r.temp}</td>
                            <td className="border border-gray-400 px-1 py-0.5">{r.rawReading}</td>
                            <td className="border border-gray-400 px-1 py-0.5">{r.correctedRh}</td>
                            <td className="border border-gray-400 px-1 py-0.5">{r.effectiveDepthHe}</td>
                            <td className="border border-gray-400 px-1 py-0.5">{r.factorKDisplay}</td>
                            <td className="border border-gray-400 px-1 py-0.5 font-bold text-emerald-800">{r.diaParticleD}</td>
                            <td className="border border-gray-400 px-1 py-0.5">{r.percentageFinerN}%</td>
                            <td className="border border-gray-400 px-1 py-0.5 font-bold text-blue-900">{r.combinedPercentageFiner}%</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>

                  {/* Soil Bifurcation Summary */}
                  <div className="mt-2 p-1.5 bg-gray-50 border border-gray-300 rounded text-[9px] flex items-center justify-between">
                    <span className="font-semibold text-gray-700">Soil Bifurcation Breakdown:</span>
                    <span>Silt (0.075 - 0.002 mm): <b>{d.hydrometerResult.bifurcation.silt}%</b></span>
                    <span>Clay (&lt; 0.002 mm): <b>{d.hydrometerResult.bifurcation.clay}%</b></span>
                    <span>Total Fines (&lt; 0.075 mm): <b>{d.hydrometerResult.bifurcation.totalFines}%</b></span>
                  </div>
                </div>
              )}
            </div>
          ))
      )}
    </div>
  );
};

const BoreholeLogTableBlock = ({ block }) => {
  const {
    boreholeNumber,
    logs = [],
    maxDepth,
    latitude,
    longitude,
    startDate,
    completionDate,
    gwt,
    surveyDate,
    projectName,
    location,
    methodOfBoring,
    boreholeRL,
  } = block;

  const METHOD_LABELS = {
    Drilling: 'Rotary Drilling',
    'Rotary Drilling': 'Rotary Drilling',
    Rotary: 'Rotary Drilling',
    Manual: 'Manual Auger',
    'Manual Auger': 'Manual Auger',
    'Manual Augering': 'Manual Auger',
  };
  const methodLabel = METHOD_LABELS[methodOfBoring] || methodOfBoring || 'Manual Auger';

  const computedMaxDepth = (() => {
    if (maxDepth != null && String(maxDepth).trim() !== '' && maxDepth !== 'NA') {
      return maxDepth;
    }
    if (logs && logs.length > 0) {
      const validDepths = logs
        .map((r) => parseFloat(r.toDepth || r.depth || r.to))
        .filter((d) => !isNaN(d) && d > 0);
      if (validDepths.length > 0) {
        return Math.max(...validDepths).toFixed(2);
      }
    }
    return 'NA';
  })();

  const bhLabel = `BH-${String(boreholeNumber).padStart(2, '0')}`;

  const safeDate = (dateStr) => formatReportDate(dateStr, 'NA');

  return (
    <div className="text-[9px] leading-tight">
      <div className="text-sm font-bold text-blue-800 uppercase tracking-wide mb-2">
        BOREHOLE LOG DATA
      </div>

      <table className="w-full border-collapse border border-gray-400 text-[9px]">
        <tbody>
          <tr>
            <td className="border border-gray-400 px-1 py-0.5 font-bold w-[18%]">Location:</td>
            <td className="border border-gray-400 px-1 py-0.5 w-[32%]">{location || 'NA'}</td>
            <td className="border border-gray-400 px-1 py-0.5 font-bold w-[20%]">
              Method of Boring:
            </td>
            <td className="border border-gray-400 px-1 py-0.5 w-[30%]">{methodLabel}</td>
          </tr>
          <tr>
            <td className="border border-gray-400 px-1 py-0.5 font-bold">Borehole No:</td>
            <td className="border border-gray-400 px-1 py-0.5 font-semibold">{bhLabel}</td>
            <td className="border border-gray-400 px-1 py-0.5 font-bold">Borehole Dia.:</td>
            <td className="border border-gray-400 px-1 py-0.5">150mm / NX</td>
          </tr>
          <tr>
            <td className="border border-gray-400 px-1 py-0.5 font-bold">Type of Structure:</td>
            <td className="border border-gray-400 px-1 py-0.5">{projectName || 'NA'}</td>
            <td className="border border-gray-400 px-1 py-0.5 font-bold">Start Date:</td>
            <td className="border border-gray-400 px-1 py-0.5">{safeDate(startDate || surveyDate)}</td>
          </tr>
          <tr>
            <td className="border border-gray-400 px-1 py-0.5 font-bold">Termination Depth (m):</td>
            <td className="border border-gray-400 px-1 py-0.5">{computedMaxDepth}</td>
            <td className="border border-gray-400 px-1 py-0.5 font-bold">Completion Date:</td>
            <td className="border border-gray-400 px-1 py-0.5">{safeDate(completionDate || surveyDate)}</td>
          </tr>
          <tr>
            <td className="border border-gray-400 px-1 py-0.5 font-bold">Borehole R.L (m):</td>
            <td className="border border-gray-400 px-1 py-0.5">
              {boreholeRL ? Number(boreholeRL).toFixed(3) : '100.000'}
            </td>
            <td className="border border-gray-400 px-1 py-0.5 font-bold">Latitude (°):</td>
            <td className="border border-gray-400 px-1 py-0.5">{latitude || 'NA'}</td>
          </tr>
          <tr>
            <td className="border border-gray-400 px-1 py-0.5 font-bold">G.W.T (m):</td>
            <td className="border border-gray-400 px-1 py-0.5">{gwt || '-'}</td>
            <td className="border border-gray-400 px-1 py-0.5 font-bold">Longitude (°):</td>
            <td className="border border-gray-400 px-1 py-0.5">{longitude || 'NA'}</td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border-collapse border border-gray-400 text-[9px] mt-0">
        <thead>
          <tr className="bg-[#f3f4f6] text-center">
            <th
              className="border border-gray-400 px-1 py-1 align-middle"
              rowSpan="2"
              style={{ width: '4%' }}
            >
              S.No.
            </th>
            <th
              className="border border-gray-400 px-1 py-1 align-middle"
              rowSpan="2"
              style={{ width: '18%' }}
            >
              Strata Description
            </th>
            <th
              className="border border-gray-400 px-1 py-1 align-middle"
              rowSpan="2"
              style={{ width: '7%' }}
            >
              Sample Type
            </th>
            <th className="border border-gray-400 px-1 py-1" colSpan="2" style={{ width: '12%' }}>
              Depth of Drilling (m)
            </th>
            <th className="border border-gray-400 px-1 py-1" colSpan="3" style={{ width: '18%' }}>
              SPT (No. of Blows)
            </th>
            <th
              className="border border-gray-400 px-1 py-1 align-middle"
              rowSpan="2"
              style={{ width: '8%' }}
            >
              N-Value (IS-2131)
            </th>
            <th
              className="border border-gray-400 px-1 py-1 align-middle"
              rowSpan="2"
              style={{ width: '6%' }}
            >
              CR (%)
            </th>
            <th
              className="border border-gray-400 px-1 py-1 align-middle"
              rowSpan="2"
              style={{ width: '6%' }}
            >
              RQD (%)
            </th>
            <th
              className="border border-gray-400 px-1 py-1 align-middle"
              rowSpan="2"
              style={{ width: '13%' }}
            >
              Remarks
            </th>
          </tr>
          <tr className="bg-[#f3f4f6] text-center">
            <th className="border border-gray-400 px-1 py-0.5">From</th>
            <th className="border border-gray-400 px-1 py-0.5">To</th>
            <th className="border border-gray-400 px-1 py-0.5">0–15 cm</th>
            <th className="border border-gray-400 px-1 py-0.5">15–30 cm</th>
            <th className="border border-gray-400 px-1 py-0.5">30–45 cm</th>
          </tr>
        </thead>
        <tbody>
          {logs.length === 0 ? (
            <tr>
              <td
                colSpan="12"
                className="border border-gray-400 px-2 py-2 text-center text-gray-400 italic"
              >
                No borehole data recorded.
              </td>
            </tr>
          ) : (
            logs.map((row, idx) => {
              const prevDepth =
                row.fromDepth ?? (idx === 0 ? '0.0' : (logs[idx - 1]?.toDepth ?? '-'));
              const toDepth = row.toDepth || row.depth || '-';
              const isDS = row.natureOfSampling === 'DS';
              const spt2n = Number(row.spt2);
              const spt3n = Number(row.spt3);
              const rawN =
                !isDS && row.natureOfSampling === 'SPT' && !isNaN(spt2n) && !isNaN(spt3n)
                  ? spt2n + spt3n
                  : null;
              const isRotary = methodOfBoring === 'Rotary Drilling';
              const nValueLimit = isRotary ? 100 : 50;
              const nValue = rawN === null ? '-' : rawN > nValueLimit ? `>${nValueLimit}` : rawN;
              return (
                <tr key={idx} className="text-center">
                  <td className="border border-gray-400 px-1 py-0.5">{idx + 1}</td>
                  <td className="border border-gray-400 px-1 py-0.5 text-left">
                    {row.soilType || '-'}
                  </td>
                  <td className="border border-gray-400 px-1 py-0.5">
                    {row.natureOfSampling || '-'}
                  </td>
                  <td className="border border-gray-400 px-1 py-0.5">{prevDepth}</td>
                  <td className="border border-gray-400 px-1 py-0.5">{toDepth}</td>
                  <td className="border border-gray-400 px-1 py-0.5">
                    {isDS ? '-' : (row.spt1 ?? '-')}
                  </td>
                  <td className="border border-gray-400 px-1 py-0.5">
                    {isDS ? '-' : (row.spt2 ?? '-')}
                  </td>
                  <td className="border border-gray-400 px-1 py-0.5">
                    {isDS ? '-' : (row.spt3 ?? '-')}
                  </td>
                  <td className="border border-gray-400 px-1 py-0.5 font-semibold">{nValue}</td>
                  <td className="border border-gray-400 px-1 py-0.5">{row.coreRecovery || '-'}</td>
                  <td className="border border-gray-400 px-1 py-0.5">{row.rqd || '-'}</td>
                  <td className="border border-gray-400 px-1 py-0.5 text-left">
                    {row.waterTable ? 'GWT observed' : ''}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      <table className="w-full border-collapse border border-gray-400 text-[8px] mt-0">
        <tbody>
          <tr>
            <td className="border border-gray-400 px-1 py-0.5 font-bold" colSpan="2">
              Description:
            </td>
            <td className="border border-gray-400 px-1 py-0.5">SPT – Standard Penetration Test</td>
            <td className="border border-gray-400 px-1 py-0.5">CR – Core Recovery</td>
            <td className="border border-gray-400 px-1 py-0.5">
              Borehole R.L – Borehole Reduced Level
            </td>
            <td className="border border-gray-400 px-1 py-0.5">WS – Washed Sample</td>
          </tr>
          <tr>
            <td className="border border-gray-400 px-1 py-0.5" colSpan="2"></td>
            <td className="border border-gray-400 px-1 py-0.5">DS – Disturbed Sample</td>
            <td className="border border-gray-400 px-1 py-0.5">RQD – Rock Quality Designation</td>
            <td className="border border-gray-400 px-1 py-0.5">G.W.T – Ground Water Level</td>
            <td className="border border-gray-400 px-1 py-0.5">NA – Not Available</td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border-collapse border border-gray-400 text-[9px] mt-0">
        <tbody>
          <tr>
            <td className="border border-gray-400 px-2 py-2 w-1/2">
              Site Engineer's Signature: _______________
            </td>
            <td className="border border-gray-400 px-2 py-2 text-right">
              Client's Signature: _______________
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

const KvTableBlock = ({ title, rows }) => (
  <div className="mb-4">
    <h3 className="text-sm font-bold text-blue-800 uppercase tracking-wide mb-2">{title}</h3>
    <table className="w-full text-[9px] border-collapse border border-gray-400">
      <thead>
        <tr className="bg-[#f3f4f6]">
          <th className="border border-gray-400 px-1 py-1 font-bold text-gray-900 text-left w-[40%]">
            Parameter
          </th>
          <th className="border border-gray-400 px-1 py-1 font-bold text-gray-900 text-left">
            Details
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className="border-b border-gray-300">
            <td className="border border-gray-400 px-1 py-1 text-gray-800 align-top">{row.key}</td>
            <td className="border border-gray-400 px-1 py-1 text-gray-800 align-top whitespace-pre-wrap break-words">
              {row.value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const DataTableBlock = ({ title, columns, rows, getCell }) => (
  <div className="mb-4">
    <h3 className="text-sm font-bold text-gray-900 border-b border-gray-200 pb-1 mb-2">{title}</h3>
    <table className="w-full text-[10px] border-collapse border border-gray-200 table-fixed">
      <thead className="bg-[#f3f4f6]">
        <tr>
          {columns.map((col) => (
            <th
              key={col.key}
              className="border border-gray-200 px-1 py-1 text-left font-semibold uppercase break-words"
            >
              {col.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, ri) => (
          <tr key={ri}>
            {columns.map((col) => (
              <td
                key={col.key}
                className="border border-gray-200 px-1 py-1 text-gray-800 align-top break-words"
              >
                {getCell ? getCell(row, col) : formatDisplayValue(row[col.key])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const FoundationDiagramBlock = ({ block }) => {
  const { row, boreholeNumber, materialType } = block;
  const { settings } = useSettings();
  const isRock = materialType === 'Rock';
  const computed = isRock ? computeRockSbcValues(row) : computeSoilSbcValues(row, settings);

  // Extract values that match the parameter cards in FoundationCrossSectionVisualisation
  const computedForDiagram = {
    qs_p1: computed.computedQs, // Approximate mapping
    settlementSBC: isRock ? null : computed.computedQa, // Rock doesn't have settlement part
    recommended: computed.computedRecommendedSbc,
    shearSBC: computed.computedQs,
  };

  return (
    <div className="mb-6 page-break-inside-avoid">
      <h3 className="text-sm font-bold text-blue-800 uppercase tracking-wide mb-2">
        Foundation Details – BH-{boreholeNumber} ({materialType})
      </h3>
      <p className="text-xs text-gray-800 leading-relaxed mb-4 text-justify">
        The foundation cross-section diagram below illustrates the typical foundation parameters and
        anticipated ground conditions for Borehole {boreholeNumber}, based on the safe bearing
        capacity calculations.
      </p>

      <div className="mx-auto max-w-2xl print:max-w-none">
        <FoundationCrossSectionVisualisation
          data={row}
          computed={computedForDiagram}
          isRock={isRock}
          rockType={row.rockType}
        />
      </div>

      <p className="text-[10px] text-gray-500 italic mt-4 text-center">
        Note: The diagram is schematic and not to scale. All dimensions are in meters unless
        specified otherwise.
      </p>
    </div>
  );
};

const SbcSummaryBlock = ({ rows, format, rlValuesNote, projectName, siteAddress }) => {
  const { settings } = useSettings();

  if (!rows || rows.length === 0) return null;

  const formatDimsSentence = (dimLabels) => {
    const unique = Array.from(new Set(dimLabels.filter(Boolean)));
    if (unique.length === 0) return 'the respective foundation dimensions indicated above';
    if (unique.length === 1) return unique[0];
    if (unique.length === 2) return `${unique[0]} and ${unique[1]}`;
    return `${unique.slice(0, -1).join(', ')}, and ${unique[unique.length - 1]}`;
  };

  if (format === 'unified') {
    // Group unified entries by (isRock, L, B): Soil groups first (asc L, B), then Rock groups (asc L, B)
    const groupedMap = new Map();
    rows.forEach((d, bhIdx) => {
      if (!d) return;
      const isRock = isRockSbcEntry(d, d.strata || d.rockType || '');
      const dims = extractSbcDimensions(d);
      const gKey = `${isRock ? 'rock' : 'soil'}|${dims.dimKey}`;
      if (!groupedMap.has(gKey)) {
        groupedMap.set(gKey, {
          isRock,
          L: dims.L,
          B: dims.B,
          dimLabel: dims.dimLabel,
          items: [],
        });
      }
      groupedMap.get(gKey).items.push({ d, bhIdx });
    });

    const orderedGroups = Array.from(groupedMap.values()).sort((a, b) => {
      if (a.isRock !== b.isRock) return a.isRock ? 1 : -1;
      if (a.L !== b.L) return a.L - b.L;
      return a.B - b.B;
    });

    const consideredDims = orderedGroups.map((g) => g.dimLabel);

    const renderUnifiedGroup = (group, groupIdx) => {
      const { isRock, dimLabel, items } = group;
      if (items.length === 0) return null;
      const allowSettlementMm = items.some(
        ({ d }) => String(d.sbcFootingType || '').trim().toLowerCase() === 'raft'
      )
        ? 50
        : 25;

      return (
        <div className="mb-6" key={`unified-grp-${groupIdx}`}>
          <p className="text-xs font-bold text-gray-800 leading-relaxed mb-2">
            Foundation Dimensions (L × B): {dimLabel}
          </p>
          <table className="w-full text-[9px] border-collapse border border-gray-400">
            <thead>
              <tr className="bg-[#f3f4f6]">
                <th className="border border-gray-400 px-1 py-1 text-center font-bold">S. No</th>
                <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                  Type of Structure / Location
                </th>
                <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                  Borehole No.
                </th>
                <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                  Depth of Foundation (from E.G.L.) (m)
                </th>
                <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                  R.L. of Foundation (from E.G.L.) (m)
                </th>
                <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                  Strata Description
                </th>
                {!isRock && (
                  <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                    Considered SPT-N Value
                  </th>
                )}
                <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                  {isRock ? 'SBC (kN/m²)' : 'SBC (kN/m²) (Shear Criteria)'}
                </th>
                {!isRock && (
                  <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                    Allowable Bearing Capacity (kN/m²) for {allowSettlementMm} mm settlement
                  </th>
                )}
                <th className="border border-gray-400 px-1 py-1 text-center font-bold">
                  Recommended SBC for Design (kN/m²)
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ d, bhIdx }, idx) => {
                const computed = isRock
                  ? computeRockSbcValues(d)
                  : computeSoilSbcValues(d, settings);
                const depthVal = parseFloat(d.sbcD || d.df || d.depthFromGL || 0);
                const rlDisplay = (() => {
                  if (isNaN(depthVal) || depthVal <= 0) return '-';
                  if (rlValuesNote === 'R.L. Values are provided as furnished by the client.') {
                    return d.boreholeRL
                      ? (parseFloat(d.boreholeRL) - depthVal).toFixed(3)
                      : 'Provided';
                  }
                  const baseRL = d.boreholeRL ? parseFloat(d.boreholeRL) : 100;
                  return !isNaN(baseRL) ? (baseRL - depthVal).toFixed(3) : '-';
                })();

                return (
                  <tr key={`unified-${groupIdx}-${bhIdx}`} className="border-b border-gray-300">
                    <td className="border border-gray-400 px-1 py-1 text-center font-bold text-gray-800">
                      {idx + 1}
                    </td>
                    <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                      {d.sbcStructure || d.structure || '-'}
                    </td>
                    <td className="border border-gray-400 px-1 py-1 text-center font-bold text-gray-800">
                      BH-{String(bhIdx + 1).padStart(2, '0')}
                    </td>
                    <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                      {d.sbcD || d.df || '-'}
                    </td>
                    <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                      {rlDisplay}
                    </td>
                    <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                      {(() => {
                        if (d.strata) return d.strata;
                        if (isRock) return d.rockType || 'Rock';
                        const type = d.soilTypeInput || d.soilType || 'soil';
                        const labels = {
                          clay: 'Clay',
                          'aggregate-coarse': 'Aggregate (Coarse)',
                          'aggregate-fine': 'Aggregate (Fine)',
                          cement: 'Cement',
                          concrete: 'Concrete',
                          soil: 'Soil',
                          rock: 'Rock',
                          bitumen: 'Bitumen',
                          steel: 'Steel',
                          water: 'Water',
                          tiles: 'Tiles',
                          bricks: 'Bricks',
                          'soil-and-rock': 'Soil and Rock',
                        };
                        return labels[type] || type;
                      })()}
                    </td>
                    {!isRock && (
                      <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                        {d.sbcN ? `N=${d.sbcN}` : '-'}
                      </td>
                    )}
                    <td className="border border-gray-400 px-1 py-1 text-center font-mono text-gray-800">
                      {computed.computedQs != null ? Number(computed.computedQs).toFixed(1) : '-'}
                    </td>
                    {!isRock && (
                      <td className="border border-gray-400 px-1 py-1 text-center font-mono text-gray-800">
                        {computed.computedQa != null ? Number(computed.computedQa).toFixed(1) : '-'}
                      </td>
                    )}
                    <td className="border border-gray-400 px-1 py-1 text-center font-bold font-mono text-gray-900">
                      {computed.computedRecommendedSbc != null
                        ? Math.round(Number(computed.computedRecommendedSbc) / 5) * 5
                        : '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    };

    return (
      <div className="mb-6">
        <h3 className="text-sm font-bold text-blue-800 uppercase tracking-wide mb-2">
          Summary of Safe Bearing Capacity
        </h3>
        <p className="text-xs text-gray-800 leading-relaxed mb-4 text-justify">
          This design report has been prepared to assess the ground conditions for its suitability
          for
          {projectName ? (
            <>
              {' '}
              &ldquo;<strong>{projectName}</strong>&rdquo;
            </>
          ) : (
            ' the proposed construction'
          )}
          {siteAddress ? (
            <>
              {' '}
              at <strong>{siteAddress}</strong>
            </>
          ) : (
            ''
          )}
          . Based on the evaluation of ground conditions, the following technical recommendations
          have been arrived.
        </p>

        <h4 className="text-xs font-bold text-blue-800 mb-3">
          6.1 Foundation Type: Isolated (Open) Foundation
        </h4>

        {orderedGroups.map((group, idx) => renderUnifiedGroup(group, idx))}

        <div className="mt-3">
          <p className="text-xs font-bold text-gray-800 mb-1">Note:</p>
          <ol className="list-decimal list-inside space-y-1 text-xs text-gray-800 leading-relaxed">
            <li>
              For the purpose of SBC calculations, foundation dimensions (L × B) of{' '}
              {formatDimsSentence(consideredDims)} have been considered. A sample calculation is
              provided in Annexure-III for reference.
            </li>
            <li>
              For N &gt; 50, N value is restricted, and it is conservatively taken as 50 for the
              purposes of design calculations.
            </li>
            <li>
              If any variations are encountered beyond the termination depth during excavation,
              further sampling and analysis are recommended.
            </li>
          </ol>
        </div>
      </div>
    );
  }

  // Standard (2D) format — group rows by (isRock, L, B) so each distinct foundation size
  // (e.g. 2.0 m × 2.0 m, 3.0 m × 3.0 m) and Rock strata gets its own table matching Master Copy.
  const tableGroupsMap = new Map();
  rows.forEach((row) => {
    const isRock = Boolean(row.isRock);
    const L = Number(row.footingLength) || 2.0;
    const B = Number(row.width) || 2.0;
    const dimKey = row.dimKey || `${L.toFixed(2)}x${B.toFixed(2)}`;
    const dimLabel = row.dimLabel || `${L.toFixed(1)} m × ${B.toFixed(1)} m`;
    const gKey = `${isRock ? 'rock' : 'soil'}|${dimKey}`;
    if (!tableGroupsMap.has(gKey)) {
      tableGroupsMap.set(gKey, {
        gKey,
        isRock,
        L,
        B,
        dimLabel,
        rows: [],
      });
    }
    tableGroupsMap.get(gKey).rows.push(row);
  });

  // Soil tables first (ascending L, B), then Rock tables (ascending L, B)
  const orderedTableGroups = Array.from(tableGroupsMap.values()).sort((a, b) => {
    if (a.isRock !== b.isRock) return a.isRock ? 1 : -1;
    if (a.L !== b.L) return a.L - b.L;
    return a.B - b.B;
  });

  // Within each table group, group rows by borehole (ascending bhIdx), sorted by depth ascending
  const buildBoreholeGroups = (groupRows) => {
    const bhMap = new Map();
    groupRows.forEach((row) => {
      const key = row.bhIdx ?? row.bhLabel;
      if (!bhMap.has(key)) {
        bhMap.set(key, {
          bhIdx: row.bhIdx ?? 0,
          bhLabel: row.bhLabel,
          structure: row.structure,
          chainage: row.chainage,
          entries: [],
        });
      }
      const grp = bhMap.get(key);
      if (!grp.structure && row.structure) grp.structure = row.structure;
      if (!grp.chainage && row.chainage) grp.chainage = row.chainage;
      grp.entries.push(row);
    });
    return Array.from(bhMap.values())
      .sort((a, b) => a.bhIdx - b.bhIdx)
      .map((grp) => ({
        ...grp,
        entries: [...grp.entries].sort((x, y) => (x.depthNum ?? 0) - (y.depthNum ?? 0)),
      }));
  };

  const consideredDimLabels = orderedTableGroups.map((g) => g.dimLabel);

  return (
    <div className="mb-6">
      <h3 className="text-sm font-bold text-blue-800 uppercase tracking-wide mb-2">
        Summary of Safe Bearing Capacity
      </h3>

      <p className="text-xs text-gray-800 leading-relaxed mb-4 text-justify">
        This design report has been prepared to assess the ground conditions for its suitability for
        {projectName ? (
          <>
            {' '}
            &ldquo;<strong>{projectName}</strong>&rdquo;
          </>
        ) : (
          ' the proposed construction'
        )}
        {siteAddress ? (
          <>
            {' '}
            at <strong>{siteAddress}</strong>
          </>
        ) : (
          ''
        )}
        . Based on the evaluation of ground conditions, the following technical recommendations have
        been arrived.
      </p>

      <h4 className="text-xs font-bold text-blue-800 mb-3">
        6.1 Foundation Type: Isolated (Open) Foundation
      </h4>

      {orderedTableGroups.map((group) => {
        const bhGroups = buildBoreholeGroups(group.rows);
        const allowSettlementMm = group.rows.some((r) => r.allowSettlementMm === 50) ? 50 : 25;
        const tableHasSdwr = group.rows.some((r) =>
          String(r.strata || '')
            .toLowerCase()
            .includes('sdwr')
        );

        return (
          <div className="mb-6" key={group.gKey}>
            <p className="text-xs font-bold text-gray-800 leading-relaxed mb-2">
              Foundation Dimensions (L × B): {group.dimLabel}
            </p>

            {group.isRock ? (
              <table className="w-full text-[9px] border-collapse border border-gray-400 mb-1">
                <thead>
                  <tr className="bg-[#f3f4f6]">
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      S. No
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Type of Structure / Location
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Borehole No.
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Depth of Foundation (from E.G.L.) (m)
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      R.L. of Foundation (from E.G.L.) (m)
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Strata Description
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      SBC (kN/m²)
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Recommended SBC for Design (kN/m²)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bhGroups.map((bhGroup, gi) =>
                    bhGroup.entries.map((row, ei) => (
                      <tr key={`${gi}-${ei}`} className="border-b border-gray-300">
                        {ei === 0 && (
                          <td
                            className="border border-gray-400 px-1 py-1 text-center font-bold align-middle text-gray-800"
                            rowSpan={bhGroup.entries.length}
                          >
                            {gi + 1}
                          </td>
                        )}
                        {ei === 0 && (
                          <td
                            className="border border-gray-400 px-1 py-1 text-center align-middle text-gray-800"
                            rowSpan={bhGroup.entries.length}
                          >
                            {bhGroup.structure && bhGroup.structure !== '-'
                              ? bhGroup.structure
                              : ''}
                            {bhGroup.chainage && bhGroup.chainage !== '-'
                              ? `${bhGroup.structure && bhGroup.structure !== '-' ? ' / ' : ''}${bhGroup.chainage}`
                              : ''}
                          </td>
                        )}
                        {ei === 0 && (
                          <td
                            className="border border-gray-400 px-1 py-1 text-center font-bold align-middle text-gray-800"
                            rowSpan={bhGroup.entries.length}
                          >
                            {bhGroup.bhLabel}
                          </td>
                        )}
                        <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                          {row.depthFromGL}
                        </td>
                        <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                          {row.foundationRL}
                        </td>
                        <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                          {row.strata}
                        </td>
                        <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                          {row.sbcShear}
                        </td>
                        <td className="border border-gray-400 px-1 py-1 text-center font-bold text-gray-900">
                          {row.recommended}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-[9px] border-collapse border border-gray-400 mb-1">
                <thead>
                  <tr className="bg-[#f3f4f6]">
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      S. No
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Type of Structure / Location
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Borehole No.
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Depth of Foundation (from E.G.L.) (m)
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      R.L. of Foundation (from E.G.L.) (m)
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Strata Description
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Considered SPT-N Value
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      SBC (kN/m²) (Shear Criteria)
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Allowable Bearing Capacity (kN/m²) for {allowSettlementMm} mm settlement
                    </th>
                    <th className="border border-gray-400 px-1 py-1 text-center font-bold align-middle">
                      Recommended SBC for Design (kN/m²)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bhGroups.map((bhGroup, gi) =>
                    bhGroup.entries.map((row, ei) => (
                      <tr key={`${gi}-${ei}`} className="border-b border-gray-300">
                        {ei === 0 && (
                          <td
                            className="border border-gray-400 px-1 py-1 text-center font-bold align-middle text-gray-800"
                            rowSpan={bhGroup.entries.length}
                          >
                            {gi + 1}
                          </td>
                        )}
                        {ei === 0 && (
                          <td
                            className="border border-gray-400 px-1 py-1 text-center align-middle text-gray-800"
                            rowSpan={bhGroup.entries.length}
                          >
                            {bhGroup.structure && bhGroup.structure !== '-'
                              ? bhGroup.structure
                              : ''}
                            {bhGroup.chainage && bhGroup.chainage !== '-'
                              ? `${bhGroup.structure && bhGroup.structure !== '-' ? ' / ' : ''}${bhGroup.chainage}`
                              : ''}
                          </td>
                        )}
                        {ei === 0 && (
                          <td
                            className="border border-gray-400 px-1 py-1 text-center font-bold align-middle text-gray-800"
                            rowSpan={bhGroup.entries.length}
                          >
                            {bhGroup.bhLabel}
                          </td>
                        )}
                        <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                          {row.depthFromGL}
                        </td>
                        <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                          {row.foundationRL}
                        </td>
                        <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                          {row.strata}
                        </td>
                        <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                          {row.nCorr}
                        </td>
                        <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                          {row.sbcShear}
                        </td>
                        <td className="border border-gray-400 px-1 py-1 text-center text-gray-800">
                          {row.qaSettlement}
                        </td>
                        <td className="border border-gray-400 px-1 py-1 text-center font-bold text-gray-900">
                          {row.recommended}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
            {tableHasSdwr && (
              <p className="text-[9px] text-gray-600 italic mt-0.5">
                *SDWR = Soft Disintegrated Weathered Rock
              </p>
            )}
          </div>
        );
      })}

      <div className="mt-3">
        <p className="text-xs font-bold text-gray-800 mb-1">Note:</p>
        <ol className="list-decimal list-inside space-y-1 text-xs text-gray-800 leading-relaxed">
          <li>
            For the purpose of SBC calculations, foundation dimensions (L × B) of{' '}
            {formatDimsSentence(consideredDimLabels)} have been considered for Isolated (open)
            foundation. A sample calculation is provided in Annexure-III for reference.
          </li>
          <li>
            For N &gt; 50, N value is restricted, and it is conservatively taken as 50 for the
            purposes of design calculations.
          </li>
          <li>
            Beyond the termination depth of each borehole, it is assumed that the same soil strata
            encountered continue. If any variations are encountered beyond the termination depth
            during excavation, further sampling and analysis are recommended.
          </li>
        </ol>
      </div>
    </div>
  );
};

const TextBlock = ({ title, content }) => (
  <div className="mb-4">
    <h3 className="text-sm font-bold text-gray-900 border-b border-gray-200 pb-1 mb-2">{title}</h3>
    <p className="text-xs text-gray-800 whitespace-pre-wrap leading-relaxed">{content}</p>
  </div>
);

const ListBlock = ({ title, items }) => (
  <div className="mb-4">
    <h3 className="text-sm font-bold text-gray-900 border-b border-gray-200 pb-1 mb-2">{title}</h3>
    <ol className="list-decimal list-inside space-y-2 text-xs text-gray-800">
      {items.map((item, i) => (
        <li key={i} className="leading-relaxed pl-1">
          {item}
        </li>
      ))}
    </ol>
  </div>
);

const PhotosBlock = ({ title, photos }) => (
  <div className="mb-4">
    <h3 className="text-sm font-bold text-gray-900 border-b border-gray-200 pb-1 mb-2">{title}</h3>
    <div className="grid grid-cols-2 gap-3">
      {photos.map((src, i) => (
        <img
          key={i}
          src={src}
          alt={`Site ${i + 1}`}
          className="w-full aspect-[4/3] object-cover border border-gray-200 rounded"
        />
      ))}
    </div>
  </div>
);

const TocBlock = ({ title, sections }) => (
  <div className="mb-6 w-full">
    <h3 className="text-base font-bold text-gray-900 border-b border-gray-200 pb-2 mb-6 uppercase tracking-wider">
      {title}
    </h3>
    <div className="space-y-4 pr-2">
      {sections.map((sec, i) => (
        <div key={i} className="flex items-baseline justify-between text-xs">
          <span className="font-semibold text-gray-800 bg-white pr-2 z-10 relative">
            {sec.title}
          </span>
          <span className="flex-1 border-b border-dotted border-gray-300 mx-2 relative top-[-4px]"></span>
          <span className="font-bold text-gray-900 bg-white pl-2 z-10 relative">
            Page {sec.pageNumber}
          </span>
        </div>
      ))}
    </div>
  </div>
);

const CoverPageBlock = ({ data }) => {
  const safeFormatDate = (dateStr) => formatReportDate(dateStr, format(new Date(), 'dd/MM/yyyy'));

  return (
    <div className="flex flex-col justify-between h-full w-full py-0 text-center">
      <div className="flex-1 flex flex-col items-center py-20">
        <h1 className="text-2xl font-bold text-blue-900 tracking-wide mb-4">
          Geotechnical Investigation Report
        </h1>
        <div className="text-center my-0 text-xs font-semibold text-gray-700">
          Report No: {data.reportId || 'EDGE2/2026/Pending'}
        </div>
        <p className="text-sm font-medium py-4 text-gray-500 mb-4">At</p>
        <p className="text-sm font-medium py-4 text-gray-500 mb-4">{data.location || 'Location'}</p>
        <p className="text-sm font-medium py-4 text-gray-500 mb-4">For</p>
        <h2 className="text-base font-bold text-gray-900 px-6 max-w-xl leading-relaxed text-center">
          {data.projectName || data.projectDetails || 'Project Details / Proposed Construction'}
        </h2>

        <div className="my-10 w-24 border-b border-gray-300"></div>

        <p className="text-sm font-semibold text-gray-500 mb-3">Submitted to</p>
        <h3 className="text-base font-bold text-blue-900 mb-2">{data.client || 'Client Name'}</h3>
        <p className="text-xs font-semibold text-blue-800 italic">
          Technical Draft Report – {safeFormatDate(data.reportCreatedOn)}
        </p>
      </div>

      <div className="border-t border-gray-200 pt-6 flex flex-col items-center">
        <p className="text-xs font-semibold text-gray-500 mb-2">Report by:</p>
        <img src={LOGO_SRC} alt="EDGE2 Logo" className="w-32 h-32 object-contain mb-2" />
        <h4 className="font-bold text-md text-gray-900 uppercase tracking-wider mb-3">
          Edge2 Engineering Solutions India Pvt. Ltd.
        </h4>

        <div className="w-full text-[10px] text-gray-600 space-y-1 max-w-2xl mx-auto">
          <p className="font-bold text-blue-900 border-b border-gray-100 pb-0.5 mb-1 text-center">
            Our Services:
          </p>
          <p className="leading-relaxed px-4 text-center">
            Soil Testing (Geotechnical Investigation), Construction & Highway Material Testing
            (Physical & Chemical), Non-Destructive Testing (NDT) & Third party Inspection.
          </p>
          <p className="text-gray-500 pt-1 text-center">
            <span className="font-bold">Address:</span> "Shivaganga Arcade", B35/130, 6th Cross, 6th
            Block, Vishweshwaraiah Layout, Ullal Upanagar, Bangalore - 560056
          </p>
          <p className="flex justify-center gap-4 text-gray-500">
            <span>
              <span className="font-bold">Email ID:</span>{' '}
              <a
                style={{ color: '#0000EE' }}
                href="mailto:info@edge2.in"
                target="_blank"
                rel="noopener noreferrer"
              >
                info@edge2.in
              </a>
            </span>
            <span>
              <span className="font-bold">Website:</span>{' '}
              <a
                style={{ color: '#0000EE' }}
                href="https://www.edge2.in"
                target="_blank"
                rel="noopener noreferrer"
              >
                www.edge2.in
              </a>
            </span>
          </p>
          <p className="font-semibold text-gray-600 text-center">
            Contact No:{' '}
            <a style={{ color: '#0000EE' }} href="tel:+919448377127">
              9448377127
            </a>{' '}
            /{' '}
            <a style={{ color: '#0000EE' }} href="tel:+9109880973810">
              9880973810
            </a>
          </p>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Topographic 3D Surface Plot (Plotly.js loaded on-demand via CDN)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 3D Borehole Stratigraphy — @react-three/fiber implementation
// ---------------------------------------------------------------------------

// Soil type → consistent hex color
const SOIL_COLOR_PALETTE = [
  '#c8a96e',
  '#a0785a',
  '#d4b483',
  '#8fbc8f',
  '#6b8e6b',
  '#b5a642',
  '#9e7b5a',
  '#7a6652',
  '#c0c0c0',
  '#808080',
  '#505050',
  '#4a4a8a',
  '#d2691e',
  '#cd853f',
  '#f4a460',
  '#deb887',
];

// Soil type → color index mapping (kept for legacy compat)
const SOIL_COLORSCALE = [
  [0.0, '#f5e6c8'],
  [0.07, '#c8a96e'],
  [0.14, '#a0785a'],
  [0.21, '#d4b483'],
  [0.28, '#8fbc8f'],
  [0.35, '#6b8e6b'],
  [0.42, '#b5a642'],
  [0.49, '#9e7b5a'],
  [0.56, '#7a6652'],
  [0.63, '#c0c0c0'],
  [0.7, '#808080'],
  [0.77, '#505050'],
  [0.84, '#4a4a8a'],
  [0.91, '#d2691e'],
  [1.0, '#8b4513'],
];

/**
 * Build per-borehole layer data from boreholeLogs for Three.js rendering.
 */
function prepareBoreholesData(boreholeLogs, maxDepths, latitudes, longitudes, soilColorMap) {
  const positions = boreholeLogs.map((_, i) => {
    const lat = parseFloat(latitudes?.[i]);
    const lon = parseFloat(longitudes?.[i]);
    return { x: !isNaN(lon) ? lon : i * 10, y: !isNaN(lat) ? lat : 0 };
  });
  const xs = positions.map((p) => p.x);
  const ys = positions.map((p) => p.y);
  const xMin = Math.min(...xs),
    xMax = Math.max(...xs);
  const yMin = Math.min(...ys),
    yMax = Math.max(...ys);
  const span = Math.max(xMax - xMin, yMax - yMin, 1);

  return boreholeLogs.map((logs, i) => {
    const bhLabel = `BH-${String(i + 1).padStart(2, '0')}`;
    const nx =
      boreholeLogs.length === 1
        ? 0
        : ((positions[i].x - xMin) / span) * (boreholeLogs.length - 1) * 8;
    const ny =
      boreholeLogs.length === 1
        ? 0
        : ((positions[i].y - yMin) / span) * (boreholeLogs.length - 1) * 8;
    const valid = (logs || [])
      .filter((r) => (r.toDepth || r.depth) && !isNaN(parseFloat(r.toDepth || r.depth)))
      .sort((a, b) => parseFloat(a.toDepth || a.depth) - parseFloat(b.toDepth || b.depth));
    const maxD =
      parseFloat(maxDepths?.[i]) ||
      (valid.length
        ? parseFloat(valid[valid.length - 1].toDepth || valid[valid.length - 1].depth)
        : 1);
    const layers = valid.map((row, idx) => {
      const top = idx === 0 ? 0 : parseFloat(valid[idx - 1].toDepth || valid[idx - 1].depth);
      const bottom = parseFloat(row.toDepth || row.depth);
      const soilType = row.soilType || 'Unknown';
      if (!soilColorMap.has(soilType)) {
        soilColorMap.set(
          soilType,
          SOIL_COLOR_PALETTE[soilColorMap.size % SOIL_COLOR_PALETTE.length]
        );
      }
      return {
        top,
        bottom,
        soilType,
        color: soilColorMap.get(soilType),
        spt: [row.spt1, row.spt2, row.spt3].filter(Boolean).join('/') || '-',
        nature: row.natureOfSampling || '-',
      };
    });
    if (layers.length && layers[layers.length - 1].bottom < maxD - 0.01) {
      const last = layers[layers.length - 1];
      layers.push({
        top: last.bottom,
        bottom: maxD,
        soilType: last.soilType,
        color: last.color,
        spt: '-',
        nature: '-',
      });
    }
    return { bhLabel, x: nx, y: ny, layers, maxDepth: maxD };
  });
}
// ── Three.js sub-components ──────────────────────────────────────────────────

function BoreholeLayer({ top, bottom, color, bhLabel, soilType, spt, nature, depthIdx }) {
  const height = Math.max(bottom - top, 0.01);
  const yCenter = -(top + height / 2);
  const [hovered, setHovered] = React.useState(false);
  return (
    <mesh
      position={[0, yCenter, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <cylinderGeometry args={[0.4, 0.4, height, 16]} />
      <meshStandardMaterial
        color={hovered ? '#ffffff' : color}
        opacity={hovered ? 0.7 : 1}
        transparent
      />
      {hovered && (
        <Html distanceFactor={20} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              background: 'rgba(15,23,42,0.92)',
              color: '#fff',
              padding: '5px 8px',
              borderRadius: 4,
              fontSize: 10,
              whiteSpace: 'nowrap',
              lineHeight: 1.5,
              border: '1px solid rgba(255,255,255,0.15)',
            }}
          >
            <strong>
              {bhLabel}-D{depthIdx + 1}
            </strong>
            <br />
            Depth: {top.toFixed(1)} – {bottom.toFixed(1)} m<br />
            Soil: {soilType}
            <br />
            Sample: {nature} | SPT: {spt}
          </div>
        </Html>
      )}
    </mesh>
  );
}

function DepthMarker({ depth, bhLabel, depthIdx, soilType }) {
  const [hovered, setHovered] = React.useState(false);
  return (
    <group position={[0, -depth, 0]}>
      <mesh
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <sphereGeometry args={[0.22, 12, 12]} />
        <meshStandardMaterial color={hovered ? '#facc15' : '#7c3aed'} />
      </mesh>
      <Text position={[0.7, 0, 0]} fontSize={0.35} color="#172554" anchorX="left" anchorY="middle">
        {`D${depthIdx + 1}`}
      </Text>
      {hovered && (
        <Html distanceFactor={20} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              background: 'rgba(15,23,42,0.92)',
              color: '#fff',
              padding: '5px 8px',
              borderRadius: 4,
              fontSize: 10,
              whiteSpace: 'nowrap',
              lineHeight: 1.5,
              border: '1px solid rgba(255,255,255,0.15)',
            }}
          >
            <strong>
              {bhLabel}-D{depthIdx + 1}
            </strong>
            <br />
            Depth: <strong>{depth.toFixed(2)} m</strong>
            <br />
            Soil: {soilType}
          </div>
        </Html>
      )}
    </group>
  );
}

function Borehole3D({ bhLabel, x, y, layers, maxDepth }) {
  return (
    <group position={[x, 0, y]}>
      {layers.map((layer, i) => (
        <BoreholeLayer key={i} {...layer} bhLabel={bhLabel} depthIdx={i} />
      ))}
      {layers.map((layer, i) => (
        <DepthMarker
          key={i}
          depth={layer.bottom}
          bhLabel={bhLabel}
          depthIdx={i}
          soilType={layer.soilType}
        />
      ))}
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.55, 0.55, 0.2, 16]} />
        <meshStandardMaterial color="#172554" />
      </mesh>
      <Text position={[0, 1.2, 0]} fontSize={0.5} color="#172554" anchorX="center" anchorY="bottom">
        {bhLabel}
      </Text>
    </group>
  );
}

function SnapshotCapture({ onCapture }) {
  const { gl, scene, camera } = useThree();
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    requestAnimationFrame(() => {
      gl.render(scene, camera);
      try {
        onCapture(gl.domElement.toDataURL('image/png'));
      } catch (_) {}
    });
  });
  return null;
}

function BoreholeScene({ boreholes, globalMaxDepth, onSnapshot }) {
  const camDist = Math.max(globalMaxDepth * 0.9, 20);
  return (
    <Canvas
      gl={{ preserveDrawingBuffer: true }}
      camera={{ position: [camDist, camDist * 0.6, camDist], fov: 45 }}
      style={{ width: '100%', height: '100%', background: '#f0f4f8' }}
    >
      <ambientLight intensity={0.7} />
      <directionalLight position={[20, 40, 30]} intensity={0.9} />
      <directionalLight position={[-20, 20, -10]} intensity={0.3} />
      <Suspense fallback={null}>
        {boreholes.map((bh, i) => (
          <Borehole3D key={i} {...bh} />
        ))}
      </Suspense>
      <gridHelper args={[Math.max(boreholes.length * 14, 30), 10, '#94a3b8', '#cbd5e1']} />
      <OrbitControls enablePan enableZoom enableRotate />
      {onSnapshot && <SnapshotCapture onCapture={onSnapshot} />}
    </Canvas>
  );
}

const Topographic3DSurfacePlotBlock = ({ block }) => {
  const [printImageUrl, setPrintImageUrl] = useState(null);
  const soilColorMapRef = useRef(new Map());

  const {
    boreholeLogs = [],
    maxDepths = [],
    latitudes = [],
    longitudes = [],
    projectName = '',
  } = block.data || {};

  const boreholes = useMemo(() => {
    soilColorMapRef.current = new Map();
    return prepareBoreholesData(
      boreholeLogs,
      maxDepths,
      latitudes,
      longitudes,
      soilColorMapRef.current
    );
  }, [boreholeLogs, maxDepths, latitudes, longitudes]);

  const globalMaxDepth = useMemo(
    () => Math.max(...boreholes.map((b) => b.maxDepth), 1),
    [boreholes]
  );

  const soilLegend = useMemo(() => {
    const seen = new Map();
    boreholes.forEach((bh) =>
      bh.layers.forEach((l) => {
        if (!seen.has(l.soilType)) seen.set(l.soilType, l.color);
      })
    );
    return Array.from(seen.entries()).map(([type, color]) => ({ type, color }));
  }, [boreholes]);

  const summaryRows = boreholeLogs.map((logs, i) => ({
    bh: `BH-${String(i + 1).padStart(2, '0')}`,
    maxDepth: maxDepths[i] || (logs.length ? logs[logs.length - 1]?.depth : '-') || '-',
    lat: latitudes[i] || '-',
    lon: longitudes[i] || '-',
    layers: (logs || []).filter((r) => r.depth).length,
  }));

  if (!boreholes.length) return null;

  return (
    <div className="mb-4">
      <h2 className="text-sm font-bold text-blue-800 uppercase tracking-wide pb-1 mb-2">
        Sub-Surface Stratigraphy – 3D Borehole Profile
      </h2>
      {projectName && <p className="text-[9px] text-gray-500 mb-2 italic">{projectName}</p>}

      {/* Screen: live Three.js canvas */}
      <div
        className="screen-only rounded border border-gray-200 bg-[#f0f4f8]"
        style={{ width: '100%', height: '480px' }}
      >
        <Suspense
          fallback={
            <div className="flex items-center justify-center h-full text-xs text-gray-400">
              Loading 3D scene…
            </div>
          }
        >
          <BoreholeScene
            boreholes={boreholes}
            globalMaxDepth={globalMaxDepth}
            onSnapshot={(url) => setPrintImageUrl(url)}
          />
        </Suspense>
      </div>

      {/* Print: static PNG snapshot */}
      {printImageUrl ? (
        <img
          src={printImageUrl}
          alt="Sub-Surface Stratigraphy 3D Borehole Profile"
          className="print-only"
          style={{ width: '100%', height: 'auto', display: 'none' }}
        />
      ) : (
        <div
          className="print-only"
          style={{
            display: 'none',
            padding: '8px',
            border: '1px solid #e5e7eb',
            borderRadius: 4,
            textAlign: 'center',
            fontSize: 10,
            color: '#6b7280',
          }}
        >
          3D Borehole Profile — open report preview to generate chart image before printing.
        </div>
      )}

      {/* Soil legend */}
      {soilLegend.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {soilLegend.map((s, i) => (
            <div key={i} className="flex items-center gap-1 text-[8px] text-gray-700">
              <span
                style={{
                  display: 'inline-block',
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  background: s.color,
                  border: '1px solid #ccc',
                  flexShrink: 0,
                }}
              />
              {s.type}
            </div>
          ))}
        </div>
      )}

      {/* Summary table */}
      {summaryRows.length > 0 && (
        <div className="mt-3">
          <p className="text-[9px] font-semibold text-gray-700 mb-1 uppercase tracking-wide">
            Borehole Summary
          </p>
          <table className="w-full text-[9px] border-collapse border border-gray-300">
            <thead className="bg-[#f3f4f6]">
              <tr>
                <th className="border border-gray-300 px-1 py-0.5 font-bold text-gray-800">
                  Borehole
                </th>
                <th className="border border-gray-300 px-1 py-0.5 font-bold text-gray-800">
                  Max Depth (m)
                </th>
                <th className="border border-gray-300 px-1 py-0.5 font-bold text-gray-800">
                  Latitude (°)
                </th>
                <th className="border border-gray-300 px-1 py-0.5 font-bold text-gray-800">
                  Longitude (°)
                </th>
                <th className="border border-gray-300 px-1 py-0.5 font-bold text-gray-800">
                  No. of Layers
                </th>
              </tr>
            </thead>
            <tbody>
              {summaryRows.map((row, i) => (
                <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                  <td className="border border-gray-300 px-1 py-0.5 font-semibold text-center">
                    {row.bh}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-center">{row.maxDepth}</td>
                  <td className="border border-gray-300 px-1 py-0.5 text-center">{row.lat}</td>
                  <td className="border border-gray-300 px-1 py-0.5 text-center">{row.lon}</td>
                  <td className="border border-gray-300 px-1 py-0.5 text-center">{row.layers}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[8px] text-gray-400 mt-1 italic">
            * Depth increases downward from ground surface (0 m). Cylinder colours = soil/rock type.
            Purple spheres = recorded depth boundaries (D1, D2…). Hover for details. Drag to rotate,
            scroll to zoom.
          </p>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------

const renderBlock = (block, index) => {
  switch (block.type) {
    case 'borehole-log-sheet':
      return <BoreholeLogTableBlock key={index} block={block} />;
    case 'sub-profile-analysis':
      return <SubProfileAnalysisTableBlock key={index} block={block} />;
    case 'particle-size-distribution-curve':
      return <ParticleSizeDistributionCurveBlock key={index} block={block} />;
    case 'topographic-3d-surface':
      return <Topographic3DSurfacePlotBlock key={index} block={block} />;
    case 'project-details':
      return <ProjectDetailsBlock key={index} data={block.data} />;
    case 'geotechnical-exploration':
      return <GeotechnicalExplorationBlock key={index} data={block.data} />;
    case 'kv-table':
      return <KvTableBlock key={index} title={block.title} rows={block.rows} />;
    case 'data-table':
      return (
        <DataTableBlock
          key={index}
          title={block.title}
          columns={block.columns}
          rows={block.rows}
          getCell={block.getCell}
        />
      );
    case 'sbc-summary':
      return (
        <SbcSummaryBlock
          key={index}
          rows={block.rows}
          format={block.format}
          rlValuesNote={block.rlValuesNote}
          projectName={block.projectName}
          siteAddress={block.siteAddress}
        />
      );
    case 'foundation-diagram':
      return <FoundationDiagramBlock key={index} block={block} />;
    case 'text':
      return <TextBlock key={index} title={block.title} content={block.content} />;
    case 'list':
      return <ListBlock key={index} title={block.title} items={block.items} />;
    case 'photos':
      return <PhotosBlock key={index} title={block.title} photos={block.photos} />;
    case 'toc':
      return <TocBlock key={index} title={block.title} sections={block.sections} />;
    default:
      return null;
  }
};

const ReportPreview = forwardRef(function ReportPreview(
  { formData, pdfUrl, onClose, onSave, isSaving },
  ref
) {
  const printRef = useRef(null);

  const pages = useMemo(() => {
    if (!formData) return [];
    const basePages = buildReportPages(formData);
    if (basePages.length === 0) return [];

    const coverPage = {
      isCoverPage: true,
      pageNumber: 1,
      isFirstPage: false,
      isContinuation: false,
      sectionTitle: null,
      blocks: [],
    };

    const tocPage = {
      isCoverPage: false,
      isFirstPage: false,
      isContinuation: false,
      sectionTitle: 'Table of Contents',
      blocks: [
        {
          type: 'toc',
          title: 'Table of Contents',
          sections: [],
        },
      ],
      pageNumber: 2,
    };

    const shiftedPages = basePages.map((p, idx) => ({
      ...p,
      pageNumber: idx + 3,
      isFirstPage: idx === 0,
    }));

    const finalPages = [coverPage, tocPage, ...shiftedPages];

    const tocSections = [];
    // tocSections.push({ title: 'Cover Page', pageNumber: 1 });
    // tocSections.push({ title: 'Table of Contents', pageNumber: 2 });
    tocSections.push({ title: 'Project Details', pageNumber: 3 });

    const seenTitles = new Set(['Cover Page', 'Table of Contents', 'Project Details']);

    shiftedPages.slice(1).forEach((page) => {
      let title = page.sectionTitle;
      if (!title && page.blocks && page.blocks.length > 0) {
        const firstBlock = page.blocks[0];
        title = firstBlock.title || formatKey(firstBlock.type);
      }

      if (title) {
        const cleanTitle = title.replace(/\s*\(Continued\)\s*/gi, '').trim();
        if (cleanTitle && !seenTitles.has(cleanTitle)) {
          seenTitles.add(cleanTitle);
          tocSections.push({
            title: cleanTitle,
            pageNumber: page.pageNumber,
          });
        }
      }
    });

    tocPage.blocks[0].sections = tocSections;

    const total = finalPages.length;
    return finalPages.map((p) => ({
      ...p,
      totalPages: total,
    }));
  }, [formData]);

  const totalPages = pages.length;
  const reportId = formData?.reportId || '';
  const reportDate = formData?.reportCreatedOn;

  const [viewMode, setViewMode] = useState('pdf'); // 'pdf' | 'html'
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [currentPdfUrl, setCurrentPdfUrl] = useState(pdfUrl || null);
  const [loadingBackendPdf, setLoadingBackendPdf] = useState(!pdfUrl);
  const [backendPdfError, setBackendPdfError] = useState(null);
  const iframeRef = useRef(null);
  const createdBlobUrlRef = useRef(null);

  const fetchBackendPdf = async () => {
    if (!formData) return;
    try {
      setLoadingBackendPdf(true);
      setBackendPdfError(null);
      const blob = await apiClient.api.reports.generatePdf(formData);
      if (createdBlobUrlRef.current) {
        URL.revokeObjectURL(createdBlobUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      createdBlobUrlRef.current = url;
      setCurrentPdfUrl(url);
    } catch (err) {
      console.error('Failed to generate backend PDF for preview:', err);
      setBackendPdfError(err.message || 'Failed to generate PDF from backend');
    } finally {
      setLoadingBackendPdf(false);
    }
  };

  useEffect(() => {
    if (pdfUrl) {
      setCurrentPdfUrl(pdfUrl);
      setLoadingBackendPdf(false);
      setBackendPdfError(null);
    } else if (formData && !currentPdfUrl) {
      fetchBackendPdf();
    }
  }, [pdfUrl, formData]);

  useEffect(() => {
    return () => {
      if (createdBlobUrlRef.current) {
        URL.revokeObjectURL(createdBlobUrlRef.current);
      }
    };
  }, []);

  const handleDownloadBackendPdf = async () => {
    try {
      setDownloadingPdf(true);
      let blobUrl = currentPdfUrl;
      if (!blobUrl) {
        const blob = await apiClient.api.reports.generatePdf(formData);
        blobUrl = URL.createObjectURL(blob);
        setCurrentPdfUrl(blobUrl);
      }
      const safeName = (reportId || 'Report').replace(/[^\w\-.]/g, '_');
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.error('Download backend PDF error:', err);
      alert('Failed to download PDF from backend: ' + err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleOpenBackendPdf = async () => {
    try {
      setDownloadingPdf(true);
      let blobUrl = currentPdfUrl;
      if (!blobUrl) {
        const blob = await apiClient.api.reports.generatePdf(formData);
        blobUrl = URL.createObjectURL(blob);
        setCurrentPdfUrl(blobUrl);
      }
      window.open(blobUrl, '_blank');
    } catch (err) {
      console.error('Open backend PDF error:', err);
      alert('Failed to open PDF from backend: ' + err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleHtmlPrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: reportId || 'Geotechnical-Report',
    pageStyle: A4_PRINT_PAGE_STYLE,
  });

  const handlePrint = () => {
    if (viewMode === 'pdf') {
      if (iframeRef.current?.contentWindow) {
        try {
          iframeRef.current.contentWindow.focus();
          iframeRef.current.contentWindow.print();
          return;
        } catch (err) {
          console.warn('Iframe print blocked, opening in window:', err);
        }
      }
      if (currentPdfUrl) {
        window.open(currentPdfUrl, '_blank');
        return;
      }
    }
    handleHtmlPrint();
  };

  useImperativeHandle(ref, () => ({ print: handlePrint }));

  useEffect(() => {
    document.body.classList.add('report-preview-open');
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('report-preview-open');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  if (!formData) return null;

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) onClose?.();
  };

  return createPortal(
    <div
      className="report-preview-overlay bg-black/60 dark:bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-label="Report preview"
      onClick={handleBackdropClick}
    >
      <div
        className="report-preview-modal bg-card text-card-foreground border border-border shadow-2xl dark:shadow-black/50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="report-preview-toolbar no-print bg-card border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-lg font-bold text-foreground">Report Preview</h2>
              <p className="text-xs text-muted-foreground">
                {reportId ? `#${reportId}` : 'Unsaved report'} ·{' '}
                {viewMode === 'pdf' ? (
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Generated
                  </span>
                ) : (
                  <span>{totalPages} page{totalPages !== 1 ? 's' : ''} (HTML)</span>
                )}
              </p>
            </div>
            <div className="hidden flex items-center rounded-lg bg-muted p-1 border border-border ml-2">
              <button
                type="button"
                onClick={() => setViewMode('pdf')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                  viewMode === 'pdf'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Report Preview
              </button>
              <button
                type="button"
                onClick={() => setViewMode('html')}
                className={`hidden px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                  viewMode === 'html'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                HTML View
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenBackendPdf}
              disabled={downloadingPdf || loadingBackendPdf}
              title="Open official backend PDF in new browser tab"
              className="text-blue-600 border-blue-200 hover:bg-blue-50 dark:hover:bg-blue-950"
            >
              {downloadingPdf ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <ExternalLink className="w-4 h-4 mr-2" />
              )}
              Open in Tab
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadBackendPdf}
              disabled={downloadingPdf || loadingBackendPdf}
              title="Download official PDF generated by backend API"
              className="text-green-700 border-green-200 hover:bg-green-50 dark:hover:bg-green-950"
            >
              {downloadingPdf ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Download className="w-4 h-4 mr-2" />
              )}
              Download PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrint}
              title={viewMode === 'pdf' ? 'Print official PDF' : 'Browser HTML print'}
            >
              <Printer className="w-4 h-4 mr-2" />
              Print
            </Button>
            {onSave && (
              <Button size="sm" onClick={onSave} disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save Report'}
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {viewMode === 'pdf' ? (
          <div className="flex-1 min-h-0 w-full h-full bg-slate-100 dark:bg-slate-900 flex flex-col relative">
            {loadingBackendPdf ? (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
                <Loader2 className="w-10 h-10 animate-spin text-primary mb-3" />
                <h4 className="text-base font-semibold text-foreground">Generating Official PDF from Backend...</h4>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                  Please wait while the Python ReportLab engine compiles the geotechnical report.
                </p>
              </div>
            ) : backendPdfError ? (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-destructive">
                <AlertTriangle className="w-10 h-10 mb-3" />
                <h4 className="text-base font-semibold">Failed to Generate Official PDF</h4>
                <p className="text-xs mt-1 max-w-md text-muted-foreground">{backendPdfError}</p>
                <div className="flex gap-2 mt-4">
                  <Button variant="outline" size="sm" onClick={fetchBackendPdf}>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Retry Backend PDF
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setViewMode('html')}>
                    Switch to HTML View
                  </Button>
                </div>
              </div>
            ) : currentPdfUrl ? (
              <iframe
                ref={iframeRef}
                src={`${currentPdfUrl}#toolbar=1&navpanes=1`}
                className="w-full h-full flex-1 min-h-0 border-0"
                title="Official Backend PDF Preview"
              />
            ) : null}
          </div>
        ) : (
          <div className="a4-preview-wrapper report-preview-scroll rounded-xl border border-border">
            <div ref={printRef} id="printable-report-root">
              {pages.map((page) => {
                if (page.isCoverPage) {
                  return (
                    <div
                      key={page.pageNumber}
                      className="a4-container bg-white relative flex flex-col justify-between"
                    >
                      <ReportWatermark />
                      <div className="a4-page-content relative z-[1] flex-1 flex flex-col justify-between h-full">
                        <CoverPageBlock data={formData} />
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={page.pageNumber} className="a4-container">
                    <ReportWatermark />
                    <div className="a4-page-content relative z-[1]">
                      <ContentPageHeader />
                      {page.isContinuation && page.sectionTitle && (
                        <div className="text-right text-[10px] text-gray-500 italic mt-[-8px] mb-2">
                          {page.sectionTitle}
                        </div>
                      )}
                      {page.blocks.map((block, i) => renderBlock(block, i))}
                    </div>
                    <div className="a4-page-footer flex items-center justify-between gap-4">
                      <span className="min-w-0 flex-1 truncate">{COMPANY_NAME}</span>
                      <div className="shrink-0 flex flex-col items-end text-right leading-tight max-w-[45%]">
                        <span className="font-semibold text-gray-700 whitespace-nowrap">
                          Page {page.pageNumber} of {totalPages}
                        </span>
                        <span className="text-[9px] text-gray-500 truncate max-w-full">
                          Report No: {reportId || 'Pending'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
});

ReportPreview.displayName = 'ReportPreview';
export default ReportPreview;
