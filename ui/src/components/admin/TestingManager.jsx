import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Loader2,
  AlertCircle,
  Package,
  CheckCircle2,
  FlaskConical,
  Beaker,
  Clock,
  Calendar,
  ArrowLeft,
  Save,
  X,
  Send,
  Edit,
  Layers,
  LandPlot,
  Compass,
  MapPin,
  Plus,
  Trash2,
  ClipboardList,
  FileText,
  Calculator,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { apiClient } from '@/lib/apiClient';
import { logAudit } from '@/lib/auditLog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AppDatePicker } from '@/components/ui/AppDatePicker';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/hooks/usePermissions';
import { useSettings } from '@/contexts/SettingsContext';
import { computeSoilSbcValues, computeRockSbcValues } from '@/utils/sbcCalculators';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { FIELD_TESTS_NO_SAMPLES } from './MaterialInwardManager';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ROLES, DEPARTMENTS } from '@/data/config';
import { useMaterials } from '@/contexts/MaterialsContext';
import { useLabTests } from '@/contexts/LabTestsContext';
import GeotechTestForm from './GeotechTestForm';
import ConcreteCubeModal from './ConcreteCubeModal';
import ActCubeModal from './ActCubeModal';
import ConcreteCoreModal from './ConcreteCoreModal';
import BrickTestModal from './BrickTestModal';
import SteelTestModal from './SteelTestModal';
import StructuralSteelTestModal from './StructuralSteelTestModal';
import FineAggregateTestModal from './FineAggregateTestModal';
import SolidHollowBlockTestModal from './SolidHollowBlockTestModal';
import PaverBlockModal from './PaverBlockModal';
import AacBlockModal from './AacBlockModal';
import FieldCbrModal from './FieldCbrModal';
import WorkflowPanel from '@/components/common/WorkflowPanel';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { camelCaseToTitleCase } from '@/lib/utils';
import { formatDateDDMMYYYY, calculateCubeTest } from '@/utils/cubeTestCalculation';
import { calculateActCubeTest, roundToNearestHalf } from '@/utils/actCubeTestCalculation';

// Names of geotechnical material types (matched against TEST_SCHEMA keys)
const GEOTECH_NAMES = ['Soil', 'Rock', 'Soil and Rock'];

const MANUAL_GEOTECH_FIELDS = [
  { key: 'sample_mark', label: 'Sample Mark / ID', type: 'text' },
  { key: 'depth', label: 'Depth (m)', type: 'text' },
  { key: 'description', label: 'Soil Description', type: 'textarea' },
  { key: 'moisture', label: 'Moisture Content (%)', type: 'number' },
  { key: 'specific_gravity', label: 'Specific Gravity', type: 'number' },
  { key: 'liquid_limit', label: 'Liquid Limit (LL)', type: 'number' },
  { key: 'plastic_limit', label: 'Plastic Limit (PL)', type: 'number' },
  { key: 'plasticity_index', label: 'Plasticity Index (PI)', type: 'number' },
  { key: 'gravel', label: 'Gravel (%)', type: 'number' },
  { key: 'sand', label: 'Sand (%)', type: 'number' },
  { key: 'silt_clay', label: 'Silt & Clay (%)', type: 'number' },
];

export const FIELD_TEST_DEFAULTS = {
  'Field CBR (California Bearing Ratio) Test': {
    standard: 'IS 2720 (Part 31) / IRC 37',
    unit: '%',
    resultLabel: 'CBR Value',
    description: 'Field in-situ California Bearing Ratio test on compacted subgrade/soil layers.',
  },
  'DCPT (Dynamic Cone Penetration Test) as per ASTM D6951': {
    standard: 'ASTM D6951 / D6951M',
    unit: 'mm/blow',
    resultLabel: 'DPI (Dynamic Penetration Index)',
    description: 'In-situ dynamic cone penetration testing using 8-kg hammer.',
  },
  'DCPT (Dynamic Cone Penetration Test) as per IS 4968 Part 1': {
    standard: 'IS 4968 (Part 1)',
    unit: 'blows / 300 mm',
    resultLabel: 'N_c Value (Blows)',
    description: 'Dynamic cone penetration test using standard 50mm cone driven by 65 kg hammer.',
  },
  'ERT (Electrical Resistivity Test)': {
    standard: 'IS 3043 / IS 1892',
    unit: 'Ω·m',
    resultLabel: 'Apparent Resistivity',
    description: 'Wenner / Schlumberger electrode configuration field measurement.',
  },
  'Field Permeability Test': {
    standard: 'IS 5529 (Part 1) / USBR 7310',
    unit: 'cm/sec',
    resultLabel: 'Coefficient of Permeability (k)',
    description: 'Pumping-in / constant head or falling head field permeability test.',
  },
  'Static PLT (Plate Load Test)': {
    standard: 'IS 1888',
    unit: 'kN/m²',
    resultLabel: 'Safe Bearing Capacity (SBC)',
    description: 'Plate load test to determine ultimate bearing capacity and settlement.',
  },
  'Cyclic PLT (Plate Load Test)': {
    standard: 'IS 5249',
    unit: 'kN/m³',
    resultLabel: 'Dynamic Coefficient (Cu / Cτ)',
    description: 'Cyclic plate load test to determine dynamic shear modulus and elastic coefficients.',
  },
  'Topographical Survey': {
    standard: 'Survey of India / Total Station Standard',
    unit: 'Levels / Coordinates (RL, m)',
    resultLabel: 'Benchmark / Datum Verified',
    description: 'Contour, elevation, and boundary topographical mapping with Total Station / DGPS.',
  },
  'Geophysical Survey': {
    standard: 'ASTM D5777 / IS 1892',
    unit: 'm/sec',
    resultLabel: 'Wave Velocity (Vp / Vs)',
    description: 'Seismic refraction / MASW survey for subsurface stratigraphic imaging.',
  },
  'Static Vertical/ Compression Pile Load Test': {
    standard: 'IS 2911 (Part 4)',
    unit: 'Tonnes',
    resultLabel: 'Safe Compressive Capacity',
    description: 'Initial / routine vertical load test on foundation pile with hydraulic jack & dial gauges.',
  },
  'Cyclic Vertical/ Compression Pile Load Test': {
    standard: 'IS 2911 (Part 4)',
    unit: 'Tonnes',
    resultLabel: 'Net Elastic & Plastic Settlement (mm)',
    description: 'Cyclic loading to separate skin friction and point resistance.',
  },
  'Lateral Pile Load Test': {
    standard: 'IS 2911 (Part 4)',
    unit: 'kN',
    resultLabel: 'Safe Lateral Load Capacity',
    description: 'Lateral load test to evaluate lateral resistance and deflection at cut-off level.',
  },
  'Pile Pull Out Test': {
    standard: 'IS 2911 (Part 4)',
    unit: 'kN',
    resultLabel: 'Safe Tension / Uplift Capacity',
    description: 'Tension / pull-out test to evaluate uplift pile capacity and shaft friction.',
  },
  'Anchor Pull Out Test': {
    standard: 'IS 10270 / IS 14448',
    unit: 'kN',
    resultLabel: 'Proof Load / Safe Pull-Out',
    description: 'Pull-out verification test on ground anchors / rock bolts / tiebacks.',
  },
  'PIT (Pile Integrity Test)': {
    standard: 'ASTM D5882',
    unit: 'Rating',
    resultLabel: 'Pile Integrity Rating (Cat A/B/C)',
    description: 'Low strain sonic impact echo test for continuity and integrity of cast-in-place piles.',
  },
  'Load Test on Cast- in- situ Footing': {
    standard: 'IS 1888 / Project Specs',
    unit: 'kN/m²',
    resultLabel: 'Safe Bearing Pressure',
    description: 'Full-scale proof load test on constructed in-situ footing.',
  },
  'Field Density by Sand Replacement Method': {
    standard: 'IS 2720 (Part 28)',
    unit: 'g/cc',
    resultLabel: 'Field Dry Density (FDD)',
    description: 'In-situ dry density determination using sand replacement method for coarse/fine soils.',
  },
  'Field Density by Core Cutter Method': {
    standard: 'IS 2720 (Part 29)',
    unit: 'g/cc',
    resultLabel: 'Field Dry Density (FDD)',
    description: 'In-situ dry density determination using standard core cutter for fine-grained cohesive soils.',
  },
};

const TestingManager = ({
  initialJobId,
  initialJobDetails,
  initialSamples,
  initialFieldTests,
  onClose,
  onSave,
  onLoadingChange,
}) => {
  const { materials, materialFormAssociations } = useMaterials();
  const { labTests } = useLabTests();

  const getCanonicalCat = useCallback(
    (cat) => {
      if (!cat) return null;
      const str = String(cat).trim();
      if (!str || str === '0' || str === 'null' || str === 'undefined') return null;
      const mat = materials.find(
        (m) =>
          String(m.id) === str ||
          (m.name && m.name.toLowerCase().trim() === str.toLowerCase())
      );
      return mat ? mat.name : str;
    },
    [materials]
  );

  const getMaterialAndForms = useCallback(
    (cat) => {
      const material = materials.find(
        (m) =>
          String(m.id) === String(cat) ||
          (m.name && m.name.toLowerCase().trim() === String(cat).toLowerCase().trim())
      );
      const materialName = material?.name || cat;

      // Hardcoded bypass: Soil, Rock, and Soil and Rock always use their solidly built out geotech forms only.
      const lowerName = String(materialName).toLowerCase().trim();
      if (['soil', 'rock', 'soil and rock'].includes(lowerName)) {
        return {
          material,
          forms: ['borehole', 'lab', 'subsoil', 'directshear'],
          isGeotech: true,
          isCube: false, isActCube: false, isConcreteCore: false, isBrick: false, isSteel: false, isStructuralSteel: false, isFineAggregate: false, isSolidHollowBlocks: false, isPaverBlock: false, isAacBlock: false,
          isRegular: false,
        };
      }

      // Hardcoded bypass: ACT (Accelerated Curing Test) Cube
      // Matches ('ACT' and 'Cube') or ('Accelerated', 'Curing', 'Cube' / 'CUube') or other ACT Cube variations.
      // Must be evaluated BEFORE generic cube check to avoid misidentifying ACT Cube as generic concrete cube.
      const hasActWord = lowerName.includes('act');
      const hasCubeWord = lowerName.includes('cube') || lowerName.includes('cuube');
      const hasAcceleratedWord = lowerName.includes('accelerated') || lowerName.includes('accelerat');
      const hasCuringWord = lowerName.includes('curing') || lowerName.includes('cure');
      if (
        (hasActWord && hasCubeWord) ||
        (hasAcceleratedWord && hasCuringWord && hasCubeWord) ||
        (hasAcceleratedWord && hasCuringWord) ||
        lowerName.includes('act cube') ||
        lowerName.includes('accelerated curing')
      ) {
        return {
          material, forms: ['actcube'],
          isGeotech: false, isCube: false, isActCube: true, isConcreteCore: false, isBrick: false, isSteel: false, isStructuralSteel: false, isFineAggregate: false, isSolidHollowBlocks: false, isPaverBlock: false, isAacBlock: false,
          isRegular: false,
        };
      }

      // Hardcoded bypass: Concrete Core
      // Matches 'concrete core', 'core', 'concrete cores', etc.
      const hasCoreWord = lowerName.includes('core');
      const hasConcreteWord = lowerName.includes('concrete');
      if (
        (hasCoreWord && hasConcreteWord) ||
        lowerName === 'concrete core' ||
        lowerName === 'concrete cores' ||
        lowerName === 'core' ||
        lowerName === 'core test' ||
        lowerName.includes('concrete core')
      ) {
        return {
          material, forms: ['concretecore'],
          isGeotech: false, isCube: false, isActCube: false, isConcreteCore: true, isBrick: false, isSteel: false, isStructuralSteel: false, isFineAggregate: false, isSolidHollowBlocks: false, isPaverBlock: false, isAacBlock: false,
          isRegular: false,
        };
      }

      if (lowerName === 'cube' || lowerName.includes('cube') || lowerName === 'concrete cube') {
        return {
          material, forms: ['cube'],
          isGeotech: false, isCube: true, isActCube: false, isConcreteCore: false, isBrick: false, isSteel: false, isStructuralSteel: false, isFineAggregate: false, isSolidHollowBlocks: false, isPaverBlock: false, isAacBlock: false,
          isRegular: false,
        };
      }

      if (lowerName === 'brick' || lowerName === 'bricks' || lowerName.includes('brick')) {
        return {
          material, forms: ['brick'],
          isGeotech: false, isCube: false, isActCube: false, isConcreteCore: false, isBrick: true, isSteel: false, isStructuralSteel: false, isFineAggregate: false, isSolidHollowBlocks: false, isPaverBlock: false, isAacBlock: false,
          isRegular: false,
        };
      }

      // Hardcoded bypass: Structural Steel
      // Matches 'structural steel', 'structural', 'ms plates', 'ms plate', 'w-beam', 'w beam', 'channel', etc.
      // Must be evaluated BEFORE generic reinforcement steel check to avoid misidentifying Structural Steel.
      const hasStructuralWord = lowerName.includes('structural');
      const hasMsPlateWord = lowerName.includes('ms plate') || lowerName.includes('ms plates') || lowerName.includes('plate');
      const hasBeamWord = lowerName.includes('w-beam') || lowerName.includes('w beam');
      const hasChannelWord = lowerName.includes('channel');
      if (
        hasStructuralWord ||
        lowerName === 'structural steel' ||
        hasMsPlateWord ||
        hasBeamWord ||
        hasChannelWord
      ) {
        return {
          material, forms: ['structuralsteel', 'structural_steel'],
          isGeotech: false, isCube: false, isActCube: false, isConcreteCore: false, isBrick: false, isSteel: false, isStructuralSteel: true, isFineAggregate: false, isSolidHollowBlocks: false, isPaverBlock: false, isAacBlock: false,
          isRegular: false,
        };
      }

      if (lowerName === 'steel' || lowerName.includes('steel') || lowerName.includes('tmt') || lowerName.includes('rebar')) {
        return {
          material, forms: ['steel'],
          isGeotech: false, isCube: false, isActCube: false, isConcreteCore: false, isBrick: false, isSteel: true, isStructuralSteel: false, isFineAggregate: false, isSolidHollowBlocks: false, isPaverBlock: false, isAacBlock: false,
          isRegular: false,
        };
      }

      const hasFineWord = lowerName.includes('fine');
      const hasAggWord  = lowerName.includes('aggregate') || lowerName.includes('agg');
      if (
        (hasFineWord && hasAggWord) ||
        lowerName === 'fine aggregate' ||
        lowerName === 'fine agg' ||
        lowerName === 'm sand' ||
        lowerName === 'river sand' ||
        lowerName === 'sand'
      ) {
        return {
          material, forms: ['fineaggregate'],
          isGeotech: false, isCube: false, isActCube: false, isConcreteCore: false, isBrick: false, isSteel: false, isStructuralSteel: false, isFineAggregate: true, isSolidHollowBlocks: false, isPaverBlock: false, isAacBlock: false,
          isRegular: false,
        };
      }

      // Hardcoded bypass: AAC Block — matches any name containing both 'aac' and 'block'
      // While looking for type matches look for both "AAC" and "Block" to match the type,
      // just like how the other material type keyword matches are being done.
      const hasAacWord = lowerName.includes('aac') || lowerName.includes('acc');
      const hasBlockWord = lowerName.includes('block');
      if ((hasAacWord && hasBlockWord) || lowerName.includes('aac block') || lowerName === 'aac') {
        return {
          material, forms: ['aacblock', 'aac_block', 'aac'],
          isGeotech: false, isCube: false, isActCube: false, isConcreteCore: false, isBrick: false, isSteel: false, isStructuralSteel: false, isFineAggregate: false, isSolidHollowBlocks: false, isPaverBlock: false, isAacBlock: true,
          isRegular: false,
        };
      }

      // Hardcoded bypass: Solid/Hollow Blocks — matches any name containing both 'block'
      // and at least one of 'solid' or 'hollow' (order-independent)
      const hasSolidWord  = lowerName.includes('solid');
      const hasHollowWord = lowerName.includes('hollow');
      if (hasBlockWord && (hasSolidWord || hasHollowWord)) {
        return {
          material, forms: ['solidhollowblocks', 'blocks'],
          isGeotech: false, isCube: false, isActCube: false, isConcreteCore: false, isBrick: false, isSteel: false, isStructuralSteel: false, isFineAggregate: false, isSolidHollowBlocks: true, isPaverBlock: false, isAacBlock: false,
          isRegular: false,
        };
      }

      // Hardcoded bypass: Paver Block — matches any name containing 'paver'
      if (lowerName.includes('paver')) {
        return {
          material, forms: ['paverblock', 'paver'],
          isGeotech: false, isCube: false, isActCube: false, isConcreteCore: false, isBrick: false, isSteel: false, isStructuralSteel: false, isFineAggregate: false, isSolidHollowBlocks: false, isPaverBlock: true, isAacBlock: false,
          isRegular: false,
        };
      }

      if (!material) {
        return {
          material: null, forms: ['regular'],
          isGeotech: false, isCube: false, isActCube: false, isConcreteCore: false, isBrick: false, isSteel: false, isStructuralSteel: false, isFineAggregate: false, isSolidHollowBlocks: false, isPaverBlock: false, isAacBlock: false,
          isRegular: true,
        };
      }
      const forms = materialFormAssociations
        .filter((a) => String(a.material_id) === String(material.id))
        .map((a) => a.form_type);
      const hasGeotech = forms.some((f) =>
        ['borehole', 'sieve', 'lab', 'subsoil', 'directshear'].includes(f)
      );
      const hasCube = forms.includes('cube');
      const hasActCube = forms.includes('actcube') || forms.includes('act_cube') || forms.includes('act');
      const hasConcreteCore = forms.includes('concretecore') || forms.includes('concrete_core') || forms.includes('core');
      const hasBrick = forms.includes('brick');
      const hasStructuralSteel = forms.includes('structuralsteel') || forms.includes('structural_steel');
      const hasSteel = forms.includes('steel');
      const hasFineAggregate = forms.includes('fineaggregate');
      const hasSolidHollowBlocks = forms.includes('solidhollowblocks') || forms.includes('solid_hollow_blocks') || forms.includes('blocks');
      const hasPaverBlock = forms.includes('paverblock') || forms.includes('paver_block') || forms.includes('paver');
      const hasAacBlock = forms.includes('aacblock') || forms.includes('aac_block') || forms.includes('aac');
      const hasRegular = forms.includes('regular');
      return {
        material,
        forms: forms.length > 0 ? forms : (hasStructuralSteel ? ['structuralsteel'] : (hasAacBlock ? ['aacblock'] : (hasPaverBlock ? ['paverblock'] : (hasConcreteCore ? ['concretecore'] : (hasActCube ? ['actcube'] : (hasCube ? ['cube'] : ['regular'])))))),
        isGeotech: hasGeotech,
        isCube: hasCube,
        isActCube: hasActCube,
        isConcreteCore: hasConcreteCore,
        isBrick: hasBrick,
        isSteel: hasSteel && !hasStructuralSteel,
        isStructuralSteel: hasStructuralSteel,
        isFineAggregate: hasFineAggregate,
        isSolidHollowBlocks: hasSolidHollowBlocks,
        isPaverBlock: hasPaverBlock,
        isAacBlock: hasAacBlock,
        isRegular: !hasCube && !hasActCube && !hasConcreteCore && !hasBrick && !hasSteel && !hasStructuralSteel && !hasFineAggregate && !hasSolidHollowBlocks && !hasPaverBlock && !hasAacBlock && (hasRegular || forms.length === 0),
      };
    },
    [materials, materialFormAssociations]
  );
  const [jobDetails, setJobDetails] = useState(null);
  const [samples, setSamples] = useState([]);
  const [inwardFieldTests, setInwardFieldTests] = useState(initialFieldTests || []);
  const [testResults, setTestResults] = useState({}); // { category: { testName: { values: {}, remarks: "" } } }
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [techCapabilities, setTechCapabilities] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [cubeModalCategory, setCubeModalCategory] = useState(null);
  const [actCubeModalCategory, setActCubeModalCategory] = useState(null);
  const [concreteCoreModalCategory, setConcreteCoreModalCategory] = useState(null);
  const [paverBlockModalCategory, setPaverBlockModalCategory] = useState(null);
  const [brickModalCategory, setBrickModalCategory] = useState(null);
  const [steelModalCategory, setSteelModalCategory] = useState(null);
  const [structuralSteelModalCategory, setStructuralSteelModalCategory] = useState(null);
  const [fineAggModalCategory, setFineAggModalCategory] = useState(null);
  const [solidHollowBlocksModalCategory, setSolidHollowBlocksModalCategory] = useState(null);
  const [aacBlockModalCategory, setAacBlockModalCategory] = useState(null);
  const [fieldCbrModalCategory, setFieldCbrModalCategory] = useState(null);
  const [entryMode, setEntryMode] = useState('Drilling'); // 'Manual' or 'Drilling'
  const [rlValuesNote, setRlValuesNote] = useState('R.L. Values are assumed.');
  const { toast } = useToast();
  const { user, isStandard } = useAuth();
  const { hasCapability } = usePermissions();
  const canAccessAllTestTypes = hasCapability('can_access_all_test_types');
  const { settings } = useSettings();

  useEffect(() => {
    if (initialJobId) {
      fetchData();
    } else {
      setLoading(false);
    }
  }, [initialJobId]);

  useEffect(() => {
    if (onLoadingChange) {
      onLoadingChange(loading);
    }
    return () => {
      if (onLoadingChange) {
        onLoadingChange(false);
      }
    };
  }, [loading, onLoadingChange]);

  // Sync initialJobDetails, initialSamples, and initialFieldTests if updated from parent
  useEffect(() => {
    if (initialJobDetails) {
      setJobDetails(initialJobDetails);
    }
  }, [initialJobDetails]);

  useEffect(() => {
    if (initialSamples && initialSamples.length > 0) {
      setSamples(initialSamples);
    }
  }, [initialSamples]);

  useEffect(() => {
    if (initialFieldTests && initialFieldTests.length > 0) {
      setInwardFieldTests(initialFieldTests);
    }
  }, [initialFieldTests]);

  // Restore saved entryMode and rlValuesNote from GeotechData when opening a geotech category dialog
  useEffect(() => {
    if (selectedCategory && getMaterialAndForms(selectedCategory).isGeotech) {
      const saved = testResults[selectedCategory]?.GeotechData?.methodOfBoring;
      if (saved) setEntryMode(saved);
      const savedRl = testResults[selectedCategory]?.GeotechData?.rlValuesNote;
      if (savedRl) setRlValuesNote(savedRl);
    }
  }, [selectedCategory, getMaterialAndForms]);

  const fetchData = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      // 1. Job details (reuse initialJobDetails if available to avoid duplicate GET /api/jobs and /api/clients)
      const jobPromise = (async () => {
        if (initialJobDetails) return initialJobDetails;
        const { data: rawJob, error: jobError } = await apiClient
          .from('jobs')
          .select('*')
          .eq('id', initialJobId)
          .single();
        if (jobError) throw jobError;

        let job = rawJob;
        if (job && job.client_id) {
          const { data: cData } = await apiClient
            .from('clients')
            .select('id, client_name')
            .eq('id', job.client_id)
            .maybeSingle();
          if (cData) job = { ...job, clients: cData };
        }
        return job;
      })();

      // 2. Fetch Samples & Inwards in parallel with Job & Tests
      const samplesPromise = (async () => {
        // Fetch inward register records always to extract field_tests
        const { data: inwards, error: inError } = await apiClient
          .from('material_inward_register')
          .select('*')
          .eq('job_id', initialJobId);

        if (inwards && inwards.length > 0) {
          let fts = [];
          inwards.forEach((r) => {
            let list = r.field_tests;
            if (typeof list === 'string') {
              try {
                list = JSON.parse(list);
              } catch (_) {}
            }
            if (Array.isArray(list)) {
              fts.push(...list);
            }
          });
          if (fts.length > 0) {
            setInwardFieldTests((prev) => [...new Set([...prev, ...fts])]);
          }
        }

        if (initialSamples && initialSamples.length > 0) return initialSamples;

        let flatSamples = [];
        if (inwards && inwards.length > 0) {
          const inwardIds = inwards.map((i) => i.id);
          const { data: sData } = await apiClient
            .from('material_samples')
            .select('*')
            .in('inward_id', inwardIds);
          flatSamples = sData || [];
        }
        if (inError) console.error('Inward fetch error:', inError);
        return flatSamples;
      })();

      // 3. Fetch Existing Test Data
      const testDataPromise = apiClient
        .from('job_tests')
        .select('*')
        .eq('job_id', initialJobId);

      // 4. Fetch Tech Capabilities
      const capsPromise = (user && user.id)
        ? apiClient
            .from('technician_capabilities')
            .select('category')
            .eq('user_id', user.id)
        : Promise.resolve({ data: [], error: null });

      // Execute all four streams in parallel
      const [job, flatSamples, testDataRes, capsRes] = await Promise.all([
        jobPromise,
        samplesPromise,
        testDataPromise,
        capsPromise,
      ]);

      setJobDetails(job);
      setSamples(flatSamples);

      const { data: testData, error: tError } = testDataRes;
      if (!tError) {
        const results = {};
        (testData || []).forEach((t) => {
          if (!t.category || t.category === '0' || t.category === 'null' || t.category === 'undefined') return;
          results[t.category] = t.results || {};
          const mat = materials.find(
            (m) =>
              String(m.id) === String(t.category) ||
              (m.name && m.name.toLowerCase().trim() === String(t.category).toLowerCase().trim())
          );
          if (mat) {
            results[mat.name] = t.results || {};
            results[mat.id] = t.results || {};
          }
        });
        setTestResults(results);
      }

      const { data: caps, error: capError } = capsRes;
      if (!capError && caps) {
        setTechCapabilities(caps.map((c) => c.category));
      }
    } catch (error) {
      console.error(error);
      toast({ title: 'Error', description: 'Failed to load data', variant: 'destructive' });
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleSaveResults = async (category, resultsOverride) => {
    setIsSaving(true);
    try {
      // Validate Geotechnical borehole depth matches maximum depth of exploration
      const geotechData = testResults[category]?.GeotechData;
      if (geotechData?.boreholeLogs?.length > 0) {
        for (let bIndex = 0; bIndex < geotechData.boreholeLogs.length; bIndex++) {
          const logs = geotechData.boreholeLogs[bIndex] || [];
          if (logs.length === 0) continue;
          const finalRow = logs[logs.length - 1];
          const finalToRaw = finalRow?.toDepth;
          const maxDepthRaw = geotechData.maxDepths?.[bIndex];

          const hasFinalTo =
            finalToRaw !== '' &&
            finalToRaw !== null &&
            finalToRaw !== undefined &&
            !isNaN(parseFloat(finalToRaw));
          const hasMaxDepth =
            maxDepthRaw !== '' &&
            maxDepthRaw !== null &&
            maxDepthRaw !== undefined &&
            !isNaN(parseFloat(maxDepthRaw));

          if (hasFinalTo || hasMaxDepth) {
            const finalToNum = hasFinalTo ? parseFloat(finalToRaw) : null;
            const maxDepthNum = hasMaxDepth ? parseFloat(maxDepthRaw) : null;

            if (
              finalToNum === null ||
              maxDepthNum === null ||
              Math.abs(finalToNum - maxDepthNum) > 0.0001
            ) {
              const bhName = `BH - ${bIndex + 1}`;
              const errorDesc =
                finalToNum === null
                  ? `${bhName}: Maximum Depth of Exploration is ${maxDepthRaw} m, but final row "To (m)" has not been entered. Both values must match.`
                  : maxDepthNum === null
                  ? `${bhName}: Final row "To (m)" is ${finalToRaw} m, but Maximum Depth of Exploration has not been entered. Both values must match.`
                  : `${bhName}: Final row "To (m)" (${finalToRaw} m) does not match Maximum Depth of Exploration (${maxDepthRaw} m).`;

              toast({
                title: 'Borehole Depth Mismatch Warning',
                description: `${errorDesc} Please ensure both values match before saving results.`,
                variant: 'destructive',
              });
              setIsSaving(false);
              return false;
            }
          }

          // Validate mandatory Core sampling fields (CR % and RQD %)
          for (let rIndex = 0; rIndex < logs.length; rIndex++) {
            const row = logs[rIndex];
            if (row?.natureOfSampling === 'Core') {
              const isCrEmpty =
                row.coreRecovery === '' ||
                row.coreRecovery === null ||
                row.coreRecovery === undefined ||
                (typeof row.coreRecovery === 'string' && row.coreRecovery.trim() === '') ||
                isNaN(parseFloat(row.coreRecovery));

              const isRqdEmpty =
                row.rqd === '' ||
                row.rqd === null ||
                row.rqd === undefined ||
                (typeof row.rqd === 'string' && row.rqd.trim() === '') ||
                isNaN(parseFloat(row.rqd));

              if (isCrEmpty || isRqdEmpty) {
                const bhName = `BH - ${bIndex + 1}`;
                const rowDepth = `depth ${row.fromDepth || '0'} - ${row.toDepth || '?'} m (Row ${rIndex + 1})`;
                const missingParts = [];
                if (isCrEmpty) missingParts.push('CR (%)');
                if (isRqdEmpty) missingParts.push('RQD (%)');

                toast({
                  title: 'Mandatory Field Missing',
                  description: `${bhName} [${rowDepth}]: ${missingParts.join(' and ')} cannot be left empty when sampling type is Core. Please fill in all mandatory fields before saving.`,
                  variant: 'destructive',
                });
                setIsSaving(false);
                return false;
              }
            }
          }
        }
      }

      let userId = typeof user.id === 'string' ? parseInt(user.id) : user.id;
      if (isNaN(userId) && user.username) {
        const { data: userData } = await apiClient
          .from('user_options')
          .select('id')
          .eq('username', user.username)
          .maybeSingle();
        if (userData) userId = userData.id;
      }

      console.log(
        '[handleSaveResults] maxDepths at save time:',
        testResults[category]?.GeotechData?.maxDepths
      );

      // Check if record exists
      const { data: existing } = await apiClient
        .from('job_tests')
        .select('id')
        .eq('job_id', initialJobId)
        .eq('category', category)
        .maybeSingle();

      const effectiveResults = resultsOverride ?? testResults;
      const recordData = {
        job_id: initialJobId,
        category,
        results: {
          ...(effectiveResults[category] || {}),
          // Stamp the entry mode so the report knows the method of boring
          ...(effectiveResults[category]?.GeotechData !== undefined && {
            GeotechData: {
              ...effectiveResults[category].GeotechData,
              methodOfBoring: entryMode,
              ...(entryMode === 'Manual Augering' && { rlValuesNote }),
            },
          }),
        },
        status: 'IN_PROGRESS',
        assigned_technician_id: userId || null,
        updated_at: new Date().toISOString(),
      };

      let error;
      if (existing && existing.id) {
        const { error: updateError } = await apiClient
          .from('job_tests')
          .update(recordData)
          .eq('id', existing.id);
        error = updateError;
        if (!error) {
          logAudit({
            userId,
            entityType: 'job_test',
            entityId: existing.id,
            entityName: `${category} for Job ${initialJobId}`,
            action: 'UPDATE',
          });
        }
      } else {
        const { data, error: insertError } = await apiClient
          .from('job_tests')
          .insert([recordData])
          .select();
        error = insertError;
        if (!error && data && data.length > 0) {
          logAudit({
            userId,
            entityType: 'job_test',
            entityId: data[0].id,
            entityName: `${category} for Job ${initialJobId}`,
            action: 'CREATE',
          });
        }
      }

      if (error) throw error;
      toast({ title: 'Progress Saved', description: `Results for ${category} have been saved.` });

      // Refetch silently to sync state without showing the loading spinner
      await fetchData({ silent: true });

      // Trigger parent callback to sync parent state
      if (onSave) onSave();
    } catch (err) {
      console.error(err);
      toast({ title: 'Error', description: 'Failed to save results', variant: 'destructive' });
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  if (loading)
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-2" />
        <p className="text-xs text-gray-500 font-medium">Loading testing data...</p>
      </div>
    );
  if (!jobDetails) return null;

  // Derive category names by looking up each sample's material_type in the materials context
  const sampleCategories = [
    ...new Set(
      samples
        .map((s) => getCanonicalCat(s.material_type))
        .filter(Boolean)
    ),
  ];

  const dataCats = Object.keys(testResults).filter(
    (c) => c && c !== '0' && c !== 'null' && c !== 'undefined'
  );
  const jobCategories = Object.keys(jobDetails?.test_types || {}).filter(
    (c) => c && c !== '0' && c !== 'null' && c !== 'undefined'
  );

  const hasMaterialsGap = samples.length > 0 && sampleCategories.length === 0;

  // Prioritize showing testing forms/input forms related to inwarded materials and field tests of the job
  // If samples or field tests exist for this job, show ONLY them to avoid duplicate IDs/categories from dataCats
  const rawList =
    sampleCategories.length > 0 || inwardFieldTests.length > 0
      ? [...sampleCategories, ...inwardFieldTests]
      : [...jobCategories, ...dataCats];

  const seenCats = new Set();
  const allCategories = [];
  rawList.forEach((raw) => {
    const canonical = getCanonicalCat(raw);
    if (!canonical) return;
    const lower = canonical.toLowerCase();
    if (!seenCats.has(lower)) {
      seenCats.add(lower);
      allCategories.push(canonical);
    }
  });

  const isSoilTech =
    isStandard() && user?.departments?.includes('Soil Investigation');

  // Authorized roles (from backend capabilities) see all categories; Technicians see only authorized or already-recorded categories
  const visibleCategories =
    canAccessAllTestTypes
      ? allCategories
      : allCategories.filter((c) => {
          if (inwardFieldTests.includes(c) || FIELD_TESTS_NO_SAMPLES.includes(c)) return true;
          if (!isStandard()) return false;

          // Check if it's geotech (Soil Investigation)
          const isGeotechCategory = getMaterialAndForms(c).isGeotech;
          if (isGeotechCategory) {
            const isSoilCategory = isSoilTech || techCapabilities.includes(c) || dataCats.includes(c);
            return isSoilCategory && user?.departments?.includes('Soil Investigation');
          }

          // Otherwise it's a regular category. Ensure they have general access:
          if (!techCapabilities.includes(c) && !dataCats.includes(c)) return false;

          // Find tests for this category (either from jobDetails.test_types or recorded in testResults)
          const assigned = (jobDetails?.test_types || {})[c] || [];
          const dataTestTypes = Object.keys(testResults[c] || {}).filter(
            (k) => k !== 'GeotechData' && k !== 'ManualData' && k !== 'status' && k !== 'remarks'
          );
          const testTypes = [...new Set([...assigned, ...dataTestTypes])];

          // If there are no tests at all, don't show the category tab to technician
          if (testTypes.length === 0) return false;

          // Ensure at least one test matches the technician's department(s)
          const hasMatchingTest = testTypes.some((testName) => {
            const testDef = labTests.find((t) => t.testType === testName);
            return testDef && user?.departments?.includes(testDef.group);
          });
          return hasMatchingTest;
        });

  return (
    <div className="w-full animate-in fade-in duration-500 space-y-4">
      {onClose && (
        <div className="flex items-center gap-4 bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm mb-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="rounded-full bg-gray-50 dark:bg-gray-700 hover:bg-primary/10 hover:text-primary dark:text-white transition-all"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">
              Job: {jobDetails?.job_code}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Record and submit test results for this job.
            </p>
          </div>
        </div>
      )}
      {visibleCategories.length > 0 ? (
        <Tabs defaultValue={visibleCategories[0]} className="w-full">
          {hasMaterialsGap && (
            <div className="mb-4 p-3 bg-primary/10 border border-primary/20 rounded-xl flex items-start gap-3 text-sm">
              <AlertCircle className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <p className="text-gray-600">
                <strong className="text-primary">Material types not set on samples.</strong> Update
                the <em>Material Inward</em> entry to assign a Material Type to each sample — tabs
                below show all available test categories as a fallback.
              </p>
            </div>
          )}
          <TabsList className="bg-transparent border-b border-border rounded-none p-0 mb-0 flex-wrap h-auto min-h-0 gap-0 justify-start w-full">
            {visibleCategories.map((cat) => {
              const isFieldTest =
                inwardFieldTests.includes(cat) ||
                FIELD_TESTS_NO_SAMPLES.includes(cat) ||
                Boolean(FIELD_TEST_DEFAULTS[cat]);
              return (
                <TabsTrigger
                  key={cat}
                  value={cat}
                  className="relative px-4 py-2.5 rounded-none bg-transparent shadow-none text-sm font-medium text-muted-foreground hover:text-foreground transition-colors
                                              data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-primary
                                              after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-0.5 after:bg-primary after:scale-x-0 after:transition-transform after:duration-200
                                              data-[state=active]:after:scale-x-100 mt-0"
                >
                  {materials.find((m) => String(m.id) === String(cat))?.name || cat}
                  {isFieldTest && (
                    <Badge
                      variant="secondary"
                      className="ml-2 text-[10px] bg-primary/10 text-primary border-primary/20 py-0 px-1.5 h-4 font-semibold"
                    >
                      Field Test
                    </Badge>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>

          {visibleCategories.map((cat) => {
            const materialName = materials.find((m) => String(m.id) === String(cat))?.name;
            const assignedTestTypes =
              (jobDetails.test_types || {})[cat] ||
              (materialName ? (jobDetails.test_types || {})[materialName] : []) ||
              [];
            const dataTestTypes = Object.keys(testResults[cat] || {}).filter(
              (k) =>
                k !== 'GeotechData' &&
                k !== 'ManualData' &&
                k !== 'CubeData' &&
                k !== 'ActCubeData' &&
                k !== 'ConcreteCoreData' &&
                k !== 'BrickData' &&
                k !== 'SteelData' &&
                k !== 'StructuralSteelData' &&
                k !== 'FineAggData' &&
                k !== 'SolidHollowBlocksData' &&
                k !== 'BlocksData' &&
                k !== 'PaverBlockData' &&
                k !== 'AacBlockData' &&
                k !== 'status' &&
                k !== 'remarks'
            );
            const isFieldTest =
              inwardFieldTests.includes(cat) ||
              FIELD_TESTS_NO_SAMPLES.includes(cat) ||
              Boolean(FIELD_TEST_DEFAULTS[cat]);
            let testTypes = [...new Set([...assignedTestTypes, ...dataTestTypes])];
            if (testTypes.length === 0 && isFieldTest) {
              testTypes = [cat];
            }
            const {
              isGeotech,
              isCube,
              isActCube,
              isConcreteCore,
              isBrick,
              isSteel,
              isStructuralSteel,
              isFineAggregate,
              isSolidHollowBlocks,
              isPaverBlock,
              isAacBlock,
              isRegular,
              forms,
            } = getMaterialAndForms(cat);
            return (
              <TabsContent key={cat} value={cat} className="space-y-6 outline-none mt-0">
                {isConcreteCore && (
                  <div className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full">
                    <div>
                      <div className="flex items-center justify-between mb-0">
                        <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                          {/* Concrete Core Test Data */}
                        </h4>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setConcreteCoreModalCategory(cat)}
                              className="h-8 text-xs"
                            >
                              <Edit className="w-3 h-3 mr-1" />
                              {testResults[cat]?.ConcreteCoreData ? 'Edit Concrete Core Test Data' : 'Enter Concrete Core Test Data'}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            <p className="text-xs">Open Concrete Core Test Input Modal per IS 516 (Part 4)</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>

                      {!testResults[cat]?.ConcreteCoreData ||
                      !testResults[cat]?.ConcreteCoreData?.observations ||
                      testResults[cat]?.ConcreteCoreData?.observations.length === 0 ? (
                        <p className="text-xs text-gray-500 dark:text-muted-foreground mb-4">Pending concrete core test input</p>
                      ) : (
                        <div className="space-y-8 mt-4">
                          <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                            <table className="w-full min-w-full text-left text-sm">
                              <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                <tr>
                                  <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                  <th className="p-2.5 font-bold whitespace-nowrap">Identification</th>
                                  <th className="p-2.5 font-bold whitespace-nowrap">Extraction Date</th>
                                  <th className="p-2.5 font-bold text-right whitespace-nowrap">Length (mm)</th>
                                  <th className="p-2.5 font-bold text-right whitespace-nowrap">Dia (mm)</th>
                                  <th className="p-2.5 font-bold text-right whitespace-nowrap">Weight (kg)</th>
                                  <th className="p-2.5 font-bold text-right whitespace-nowrap">Load (kN)</th>
                                  <th className="p-2.5 font-bold text-right whitespace-nowrap">Cyl. Str. (N/mm²)</th>
                                  <th className="p-2.5 font-bold text-right whitespace-nowrap">L/D</th>
                                  <th className="p-2.5 font-bold text-right whitespace-nowrap">H/D CF</th>
                                  <th className="p-2.5 font-bold text-right whitespace-nowrap">Dia CF</th>
                                  <th className="p-2.5 font-bold text-right whitespace-nowrap bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-300">
                                    Corr. Cyl. (N/mm²)
                                  </th>
                                  <th className="p-2.5 font-bold text-right whitespace-nowrap bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-300">
                                    Eq. Cube (N/mm²)
                                  </th>
                                  <th className="p-2.5 font-bold text-center whitespace-nowrap">Failure Type</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100 dark:divide-border">
                                {testResults[cat]?.ConcreteCoreData?.observations?.map((obs, idx) => (
                                  <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                    <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{obs.trialNo || idx + 1}</td>
                                    <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">{obs.identification || '-'}</td>
                                    <td className="p-2.5 text-gray-600 dark:text-muted-foreground">{obs.extractionDate || '-'}</td>
                                    <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.length || '-'}</td>
                                    <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.dia || '-'}</td>
                                    <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.weightKg || '-'}</td>
                                    <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.failureLoadKn || '-'}</td>
                                    <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.cylStrength || '-'}</td>
                                    <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.ldRatio || '-'}</td>
                                    <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.correctionFactor || '-'}</td>
                                    <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">
                                      {obs.diaFactor !== null && obs.diaFactor !== undefined
                                        ? Number(obs.diaFactor).toFixed(2)
                                        : '-'}
                                    </td>
                                    <td className="p-2.5 text-right font-mono font-bold text-blue-900 dark:text-blue-300 bg-blue-50/40 dark:bg-blue-950/30">
                                      {obs.corrCylStrength || '-'}
                                    </td>
                                    <td className="p-2.5 text-right font-mono font-black text-indigo-900 dark:text-indigo-300 bg-indigo-50/40 dark:bg-indigo-950/30">
                                      {obs.cubeStrength || '-'}
                                    </td>
                                    <td className="p-2.5 text-center">
                                      <Badge
                                        variant="outline"
                                        className={`text-[10px] ${
                                          obs.failureType === 'Satisfactory'
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                                            : 'bg-red-50 text-red-700 border-red-300 dark:bg-red-950/40 dark:text-red-400 dark:border-red-800'
                                        }`}
                                      >
                                        {obs.failureType || 'Satisfactory'}
                                      </Badge>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-blue-50/40 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/40">
                            <div className="flex flex-wrap items-center gap-6">
                              <div>
                                <span className="text-[10px] uppercase font-bold text-indigo-800 dark:text-indigo-400">
                                  Avg Equivalent Cube Compressive Strength (Final Result)
                                </span>
                                <div className="flex items-baseline gap-1.5">
                                  <span className="text-xl font-black text-indigo-900 dark:text-indigo-300 font-mono">
                                    {testResults[cat]?.ConcreteCoreData?.avgCubeStrength || testResults[cat]?.ConcreteCoreData?.reportedStrength || '-'}
                                  </span>
                                  <span className="text-xs font-bold text-indigo-800 dark:text-indigo-400">N/mm²</span>
                                </div>
                              </div>
                              {testResults[cat]?.ConcreteCoreData?.avgCorrCylStrength && (
                                <div title="Recorded for testing data (excluded from final report)">
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">
                                    Avg Corr. Cylinder Strength
                                  </span>
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-sm font-semibold text-gray-700 dark:text-muted-foreground font-mono">
                                      {testResults[cat]?.ConcreteCoreData?.avgCorrCylStrength}
                                    </span>
                                    <span className="text-xs text-gray-500 dark:text-muted-foreground">N/mm²</span>
                                  </div>
                                </div>
                              )}
                              {testResults[cat]?.ConcreteCoreData?.avgWeight && (
                                <div title="Recorded for testing data (excluded from final report)">
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">
                                    Average Weight
                                  </span>
                                  <div className="text-sm font-semibold text-gray-700 dark:text-muted-foreground font-mono">
                                    {testResults[cat]?.ConcreteCoreData?.avgWeight} kg
                                  </div>
                                </div>
                              )}
                              {testResults[cat]?.ConcreteCoreData?.avgLdRatio && (
                                <div title="Recorded for testing data (excluded from final report)">
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">
                                    Average H/D Ratio
                                  </span>
                                  <div className="text-sm font-semibold text-gray-700 dark:text-muted-foreground font-mono">
                                    {testResults[cat]?.ConcreteCoreData?.avgLdRatio}
                                  </div>
                                </div>
                              )}
                              {testResults[cat]?.ConcreteCoreData?.cappingMaterial && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">
                                    Capping Material
                                  </span>
                                  <div className="text-sm font-medium text-gray-700 dark:text-foreground">
                                    {testResults[cat]?.ConcreteCoreData?.cappingMaterial}
                                  </div>
                                </div>
                              )}
                            </div>
                            <div className="text-right text-[11px] text-gray-500 dark:text-muted-foreground">
                              IS 516 (Part 4) : 2018 (Round up nearest 0.5)
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {isActCube && (
                  <div className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full">
                    <div>
                      <div className="flex items-center justify-between mb-0">
                        <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                          {/* ACT (Accelerated Curing Test) Cube Test Data */}
                        </h4>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setActCubeModalCategory(cat)}
                              className="h-8 text-xs"
                            >
                              <Edit className="w-3 h-3 mr-1" />
                              {testResults[cat]?.ActCubeData ? 'Edit ACT Cube Test Data' : 'Enter ACT Cube Test Data'}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            <p className="text-xs">Open ACT Cube Test Input Modal per IS 9013 / IS 516</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>

                      {!testResults[cat]?.ActCubeData ||
                      !testResults[cat]?.ActCubeData?.observations ||
                      testResults[cat]?.ActCubeData?.observations.length === 0 ? (
                        <p className="text-xs text-gray-500 dark:text-muted-foreground mb-4">Pending ACT cube test input</p>
                      ) : (() => {
                        const actCubeCalc = testResults[cat]?.ActCubeData?.observations?.length
                          ? calculateActCubeTest(testResults[cat].ActCubeData.observations, testResults[cat].ActCubeData)
                          : null;
                        const displayAvgPredicted =
                          testResults[cat]?.ActCubeData?.avgPredicted28DayStrength ||
                          testResults[cat]?.ActCubeData?.reportedStrength ||
                          actCubeCalc?.averagePredictedStrengthFormatted ||
                          '-';
                        const displayAvgStrength =
                          testResults[cat]?.ActCubeData?.avgCompressiveStrength ||
                          actCubeCalc?.averageStrengthFormatted ||
                          '-';
                        const displayAvgWeight =
                          testResults[cat]?.ActCubeData?.avgWeight ||
                          actCubeCalc?.averageWeightFormatted;
                        const isOutlierApplied = Boolean(
                          actCubeCalc?.isOutlierClauseApplied ?? testResults[cat]?.ActCubeData?.isOutlierClauseApplied
                        );
                        const closestVals =
                          actCubeCalc?.closestValues || testResults[cat]?.ActCubeData?.closestValues || [];
                        const clauseNote =
                          actCubeCalc?.calculationClauseNote || testResults[cat]?.ActCubeData?.calculationClauseNote || '';

                        return (
                          <div className="space-y-8 mt-4">
                            <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                              <table className="w-full min-w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                  <tr>
                                    <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                    <th className="p-2.5 font-bold whitespace-nowrap">Identification</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Dimensions (mm)</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Area (mm²)</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Casting Date</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Testing Date</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Age (days)</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap">Weight (kg)</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap">Failure Load (kN)</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-300">
                                      ACT Compressive strength (N/mm²)
                                    </th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-300">
                                      Predicted 28d Compressive Strength (N/mm²)
                                    </th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Failure Type</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-border">
                                  {testResults[cat]?.ActCubeData?.observations?.map((obs, idx) => {
                                    const rowCalc = actCubeCalc?.rows?.[idx];
                                    const rawAge = obs.ageDays !== undefined && obs.ageDays !== null && obs.ageDays !== '' ? obs.ageDays : rowCalc?.ageFormatted;
                                    const cleanAge = rawAge ? String(rawAge).replace(/d$/i, '').trim() : '-';
                                    const isExcluded = Boolean(rowCalc?.isExcludedFromAverage ?? obs.isExcludedFromAverage);
                                    const predVal =
                                      rowCalc?.predicted28DayFormatted ||
                                      (obs.predicted28DayStrength
                                        ? (() => {
                                            const num = parseFloat(obs.predicted28DayStrength);
                                            if (isNaN(num)) return obs.predicted28DayStrength;
                                            const r = roundToNearestHalf(num);
                                            return r % 1 === 0 ? r.toFixed(1) : r.toFixed(2);
                                          })()
                                        : '-');

                                    return (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">
                                          {obs.trialNo || idx + 1}
                                        </td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">
                                          {obs.cubeId || '-'}
                                        </td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">
                                          {`${obs.length || 150}×${obs.breadth || 150}×${obs.height || 150}`}
                                        </td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">
                                          {obs.area || rowCalc?.areaFormatted || '22500'}
                                        </td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">
                                          {formatDateDDMMYYYY(obs.dateOfCasting)}
                                        </td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">
                                          {formatDateDDMMYYYY(obs.dateOfTesting)}
                                        </td>
                                        <td className="p-2.5 text-center font-mono font-medium text-gray-800 dark:text-foreground">
                                          {cleanAge || '-'}
                                        </td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">
                                          {obs.weightKg || '-'}
                                        </td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">
                                          {obs.failureLoadKn || rowCalc?.loadFormatted || '-'}
                                        </td>
                                        <td className={`p-2.5 text-right font-mono font-bold text-teal-900 dark:text-teal-300 bg-teal-50/40 dark:bg-teal-950/30 ${isExcluded ? 'line-through text-gray-400' : ''}`}>
                                          <span>{rowCalc?.strengthFormatted || obs.compressiveStrength || '-'}</span>
                                          {isExcluded && (
                                            <span
                                              className="no-underline ml-1 text-[10px] text-amber-600 font-normal cursor-help"
                                              title="Excluded from batch representative average per IS 516 Cl 3.6 (> ±15% variation from mean)"
                                            >
                                              *
                                            </span>
                                          )}
                                        </td>
                                        <td className={`p-2.5 text-right font-mono font-black text-emerald-900 dark:text-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/30 ${isExcluded ? 'line-through text-gray-400' : ''}`}>
                                          <span>{predVal}</span>
                                          {isExcluded && (
                                            <span
                                              className="no-underline ml-1 text-[10px] text-amber-600 font-normal cursor-help"
                                              title="Excluded from batch representative average per IS 516 Cl 3.6 (> ±15% variation from mean)"
                                            >
                                              *
                                            </span>
                                          )}
                                        </td>
                                        <td className="p-2.5 text-center">
                                          <Badge
                                            variant="outline"
                                            className={`text-[10px] ${
                                              obs.failureType === 'Satisfactory'
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                                                : 'bg-red-50 text-red-700 border-red-300 dark:bg-red-950/40 dark:text-red-400 dark:border-red-800'
                                            }`}
                                          >
                                            {obs.failureType || 'Satisfactory'}
                                          </Badge>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-teal-50/40 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-800/40">
                              <div className="flex flex-wrap items-center gap-6">
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                                    Predicted 28 days Compressive Strength (Final Report Result)
                                  </span>
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-xl font-black text-emerald-900 dark:text-emerald-300 font-mono">
                                      {displayAvgPredicted}
                                    </span>
                                    <span className="text-xs font-bold text-emerald-800 dark:text-emerald-400">N/mm²</span>
                                  </div>
                                </div>
                                {displayAvgStrength && displayAvgStrength !== '-' && (
                                  <div title="Recorded for testing data (excluded from final report)">
                                    <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">
                                      Avg ACT Strength (Ra)
                                    </span>
                                    <div className="flex items-baseline gap-1.5">
                                      <span className="text-sm font-semibold text-gray-700 dark:text-muted-foreground font-mono">
                                        {displayAvgStrength}
                                      </span>
                                      <span className="text-xs text-gray-500 dark:text-muted-foreground">N/mm²</span>
                                    </div>
                                  </div>
                                )}
                                {displayAvgWeight && (
                                  <div title="Recorded for testing data (excluded from final report)">
                                    <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">
                                      Average Weight
                                    </span>
                                    <div className="text-sm font-semibold text-gray-700 dark:text-muted-foreground font-mono">
                                      {displayAvgWeight} kg
                                    </div>
                                  </div>
                                )}
                                {testResults[cat]?.ActCubeData?.waterAdditionDateTime && (
                                  <div>
                                    <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">
                                      Water Addition
                                    </span>
                                    <div className="text-sm font-medium text-gray-700 dark:text-foreground font-mono">
                                      {testResults[cat]?.ActCubeData?.waterAdditionDateTime}
                                    </div>
                                  </div>
                                )}
                              </div>
                              <div className="text-right text-[11px] text-gray-500 dark:text-muted-foreground">
                                {isOutlierApplied ? (
                                  <span
                                    className="text-amber-800 dark:text-amber-400 font-semibold"
                                    title={clauseNote}
                                  >
                                    IS 516 Cl 3.6: Variation &gt; &plusmn;15% &bull; Avg of 2 closest values applied ({
                                      closestVals.map((v) => (typeof v === 'number' ? v.toFixed(2) : v)).join(', ')
                                    } N/mm&sup2;)
                                  </span>
                                ) : (
                                  'IS 9013 Clause 9: R₂₈ = 1.64 × Rₐ + 8.09 (Round up nearest 0.5)'
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
                {isCube && (
                  <div className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full">
                    <div>
                      <div className="flex items-center justify-between mb-0">
                        <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                          {/* Concrete Cube Test Data */}
                        </h4>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCubeModalCategory(cat)}
                              className="h-8 text-xs"
                            >
                              <Edit className="w-3 h-3 mr-1" />
                              {testResults[cat]?.CubeData ? 'Edit Concrete cube Test Data' : 'Enter Concrete cube Test Data'}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            <p className="text-xs">Open Concrete Cube Test Input Modal per IS 516</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>

                      {!testResults[cat]?.CubeData ||
                      !testResults[cat]?.CubeData?.observations ||
                      testResults[cat]?.CubeData?.observations.length === 0 ? (
                        <p className="text-xs text-gray-500 dark:text-muted-foreground mb-4">Pending concrete cube test input</p>
                      ) : (() => {
                        const cubeCalc = testResults[cat]?.CubeData?.observations?.length
                          ? calculateCubeTest(testResults[cat].CubeData.observations, testResults[cat].CubeData)
                          : null;
                        const displayAvgStrength =
                          cubeCalc?.averageStrengthFormatted ||
                          testResults[cat]?.CubeData?.avgCompressiveStrength ||
                          '-';
                        const isOutlierApplied = Boolean(
                          cubeCalc?.isOutlierClauseApplied ?? testResults[cat]?.CubeData?.isOutlierClauseApplied
                        );
                        const closestVals =
                          cubeCalc?.closestValues || testResults[cat]?.CubeData?.closestValues || [];
                        const clauseNote =
                          cubeCalc?.calculationClauseNote || testResults[cat]?.CubeData?.calculationClauseNote || '';

                        return (
                          <div className="space-y-8 mt-4">
                            <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                              <table className="w-full min-w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                  <tr>
                                    <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                    <th className="p-2.5 font-bold whitespace-nowrap">Identification</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Dimensions (mm)</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Area (mm²)</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Casting Date</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Testing Date</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Age (days)</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap">Weight (kg)</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap">Failure Load (kN)</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300">
                                      Compressive strength (N/mm²)
                                    </th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Failure Type</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-border">
                                  {testResults[cat]?.CubeData?.observations?.map((obs, idx) => {
                                    const rowCalc = cubeCalc?.rows?.[idx];
                                    const strengthVal = obs.compressiveStrength || rowCalc?.strengthFormatted || '-';
                                    const isExcluded = Boolean(rowCalc?.isExcludedFromAverage);

                                    return (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{obs.trialNo || idx + 1}</td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">{obs.cubeId || '-'}</td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{`${obs.length || 150}×${obs.breadth || 150}×${obs.height || 150}`}</td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{obs.area || rowCalc?.areaFormatted || '22500'}</td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{formatDateDDMMYYYY(obs.dateOfCasting)}</td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{formatDateDDMMYYYY(obs.dateOfTesting)}</td>
                                        <td className="p-2.5 text-center font-mono">
                                          {obs.ageDays !== undefined && obs.ageDays !== null && obs.ageDays !== ''
                                            ? String(obs.ageDays).replace(/d$/i, '').trim()
                                            : rowCalc?.ageFormatted || '-'}
                                        </td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.weightKg || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.failureLoadKn || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-amber-900 dark:text-amber-300 bg-amber-50/40 dark:bg-amber-950/30">
                                          <span>{strengthVal}</span>
                                          {isExcluded && (
                                            <span
                                              className="ml-1 text-[10px] text-amber-600 font-normal cursor-help"
                                              title="Excluded from batch representative average per IS 516 Cl 3.6 (> ±15% variation from mean)"
                                            >
                                              *
                                            </span>
                                          )}
                                        </td>
                                        <td className="p-2.5 text-center">
                                          <Badge
                                            variant="outline"
                                            className={`text-[10px] ${
                                              obs.failureType === 'Satisfactory'
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                                                : 'bg-red-50 text-red-700 border-red-300 dark:bg-red-950/40 dark:text-red-400 dark:border-red-800'
                                            }`}
                                          >
                                            {obs.failureType || 'Satisfactory'}
                                          </Badge>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-amber-50/40 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40">
                              <div className="flex items-center gap-6">
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-amber-800 dark:text-amber-400">
                                    Average Compressive Strength
                                  </span>
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-xl font-black text-amber-900 dark:text-amber-300 font-mono">
                                      {displayAvgStrength}
                                    </span>
                                    <span className="text-xs font-bold text-amber-800 dark:text-amber-400">N/mm²</span>
                                  </div>
                                </div>
                                {testResults[cat]?.CubeData?.avgWeight && (
                                  <div title="Recorded for testing data (excluded from final report per IS 516)">
                                    <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">
                                      Average Weight
                                    </span>
                                    <div className="text-sm font-bold text-gray-800 dark:text-foreground font-mono">
                                      {testResults[cat]?.CubeData?.avgWeight} kg
                                    </div>
                                  </div>
                                )}
                              </div>
                              <div className="text-right text-[11px] text-gray-500 dark:text-muted-foreground">
                                {isOutlierApplied ? (
                                  <span
                                    className="text-amber-800 dark:text-amber-400 font-semibold"
                                    title={clauseNote}
                                  >
                                    IS 516 Cl 3.6: Variation &gt; &plusmn;15% &bull; Avg of 2 closest values applied ({
                                      closestVals.map((v) => (typeof v === 'number' ? v.toFixed(2) : v)).join(', ')
                                    } N/mm&sup2;)
                                  </span>
                                ) : (
                                  'IS 516: Round up nearest 0.5 value applied'
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
                {isBrick && (
                  <div className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full">
                    <div>
                      <div className="flex items-center justify-between mb-0">
                        <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                          {/* Brick Test Data */}
                        </h4>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setBrickModalCategory(cat)}
                              className="h-8 text-xs"
                            >
                              <Edit className="w-3 h-3 mr-1" />
                              {testResults[cat]?.BrickData ? 'Edit Bricks Test Data' : 'Enter Bricks Test Data'}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            <p className="text-xs">Open Brick Test Input Modal per IS 3495 / IS 1077</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>

                      {!testResults[cat]?.BrickData ? (
                        <p className="text-xs text-gray-500 dark:text-muted-foreground mb-4">Pending brick test input</p>
                      ) : (
                        <div className="space-y-4 mt-3">
                          {/* Compressive Strength summary */}
                          {testResults[cat].BrickData.compressiveStrength?.avgCompressiveStrength && (
                            <div className="flex flex-wrap gap-4 p-4 rounded-xl bg-red-50/40 dark:bg-red-950/20 border border-red-200 dark:border-red-800/40">
                              <div>
                                <span className="text-[10px] uppercase font-bold text-red-800 dark:text-red-400">Avg Compressive Strength</span>
                                <div className="flex items-baseline gap-1.5">
                                  <span className="text-xl font-black text-red-900 dark:text-red-300 font-mono">
                                    {testResults[cat].BrickData.compressiveStrength.avgCompressiveStrength}
                                  </span>
                                  <span className="text-xs font-bold text-red-800 dark:text-red-400">N/mm²</span>
                                </div>
                              </div>
                              {testResults[cat].BrickData.waterAbsorption?.avgWaterAbsorption && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-blue-800 dark:text-blue-400">Avg Water Absorption</span>
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-xl font-black text-blue-900 dark:text-blue-300 font-mono">
                                      {testResults[cat].BrickData.waterAbsorption.avgWaterAbsorption}
                                    </span>
                                    <span className="text-xs font-bold text-blue-800 dark:text-blue-400">%</span>
                                  </div>
                                </div>
                              )}
                              {testResults[cat].BrickData.efflorescence?.observations?.length > 0 && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">Efflorescence</span>
                                  <div className="text-sm font-bold text-gray-800 dark:text-foreground">
                                    {testResults[cat].BrickData.efflorescence.observations[0]?.rating || 'Nil'}
                                    {testResults[cat].BrickData.efflorescence.observations.length > 1 && (
                                      <span className="text-xs font-normal text-gray-500 dark:text-muted-foreground ml-1">
                                        ({testResults[cat].BrickData.efflorescence.observations.length} specimens)
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                              {(testResults[cat].BrickData.dimensions?.avgLength || testResults[cat].BrickData.dimensions?.totalLength) && (() => {
                                const dims = testResults[cat].BrickData.dimensions;
                                const l = dims.avgLength ?? dims.totalLength;
                                const b = dims.avgWidth ?? dims.totalWidth;
                                const h = dims.avgHeight ?? dims.totalHeight;
                                const parts = [];
                                if (l != null) parts.push(`Length, L = ${l} mm`);
                                if (b != null) parts.push(`Breadth, B = ${b} mm`);
                                if (h != null) parts.push(`Height, H = ${h} mm`);
                                return (
                                  <div>
                                    <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">Dimensions</span>
                                    <div className="text-sm font-bold text-gray-800 dark:text-foreground font-mono">
                                      {parts.join('; ')}
                                    </div>
                                  </div>
                                );
                              })()}
                              <div className="text-right text-[11px] text-gray-500 dark:text-muted-foreground self-end ml-auto">
                                IS 3495 / IS 1077
                              </div>
                            </div>
                          )}

                          {/* Compressive strength observations table */}
                          {testResults[cat].BrickData.compressiveStrength?.observations?.length > 0 && (
                            <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                              <table className="w-full min-w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                  <tr>
                                    <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                    <th className="p-2.5 font-bold whitespace-nowrap">Identification</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">L (mm)</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">W (mm)</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">H (mm)</th>
                                    <th className="p-2.5 font-bold text-center whitespace-nowrap">Area (mm²)</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap">Load (kN)</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-300">Strength (N/mm²)</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-border">
                                  {testResults[cat].BrickData.compressiveStrength.observations.map((obs, idx) => (
                                    <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                      <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{obs.slNo || idx + 1}</td>
                                      <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">{obs.brickId || '-'}</td>
                                      <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{obs.length || '-'}</td>
                                      <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{obs.width || '-'}</td>
                                      <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{obs.height || '-'}</td>
                                      <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{obs.area || '-'}</td>
                                      <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.failureLoadKn || '-'}</td>
                                      <td className="p-2.5 text-right font-mono font-bold text-red-900 dark:text-red-300 bg-red-50/40 dark:bg-red-950/30">{obs.strength || '-'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {isSteel && (
                  <div className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full">
                    <div>
                      <div className="flex items-center justify-between mb-0">
                        <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                          {/* Steel Test Data */}
                        </h4>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSteelModalCategory(cat)}
                              className="h-8 text-xs"
                            >
                              <Edit className="w-3 h-3 mr-1" />
                              {testResults[cat]?.SteelData ? 'Edit Steel Test Data' : 'Enter Steel Test Data'}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            <p className="text-xs">Open Steel Test Input Modal per IS 1786 / IS 1608</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>

                      {!testResults[cat]?.SteelData ? (
                        <p className="text-xs text-gray-500 dark:text-muted-foreground mb-4">Pending steel test input</p>
                      ) : (
                        <div className="space-y-4 mt-3">
                          {/* Summary row */}
                          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-50/60 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-700/50">
                            <div className="flex flex-wrap items-center gap-6">
                              {testResults[cat].SteelData.avgYieldStress && (
                                <div title="Recorded for testing data only (excluded from final report; only individual results are required)">
                                  <span className="text-[10px] uppercase font-bold text-amber-800 dark:text-amber-400">
                                    Avg Yield Stress
                                  </span>
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-xl font-black text-amber-900 dark:text-amber-300 font-mono">
                                      {testResults[cat].SteelData.avgYieldStress}
                                    </span>
                                    <span className="text-xs font-bold text-amber-700 dark:text-amber-400">N/mm²</span>
                                  </div>
                                </div>
                              )}
                              {testResults[cat].SteelData.avgTensileStrength && (
                                <div title="Recorded for testing data only (excluded from final report; only individual results are required)">
                                  <span className="text-[10px] uppercase font-bold text-orange-800 dark:text-orange-400">
                                    Avg Ultimate Tensile Strength
                                  </span>
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-xl font-black text-orange-900 dark:text-orange-300 font-mono">
                                      {testResults[cat].SteelData.avgTensileStrength}
                                    </span>
                                    <span className="text-xs font-bold text-orange-700 dark:text-orange-400">N/mm²</span>
                                  </div>
                                </div>
                              )}
                              {testResults[cat].SteelData.avgElongation && (
                                <div title="Recorded for testing data only (excluded from final report; only individual results are required)">
                                  <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                                    Avg Elongation
                                  </span>
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-xl font-black text-emerald-900 dark:text-emerald-300 font-mono">
                                      {testResults[cat].SteelData.avgElongation}
                                    </span>
                                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">%</span>
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="text-right text-[11px] text-gray-500 dark:text-muted-foreground self-end ml-auto flex flex-col items-end gap-1">
                              <span className="text-[10px] font-semibold text-amber-800 dark:text-amber-400 bg-amber-100/70 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800">
                                Testing Data Only • Excluded from final report (individual results only)
                              </span>
                              <span>IS 1786: 2008 / IS 1608-1: 2022</span>
                            </div>
                          </div>

                          {/* Observations table */}
                          {testResults[cat].SteelData.observations?.length > 0 && (() => {
                            const steelData = testResults[cat].SteelData;
                            const steelObs = steelData.observations || [];
                            const clientRefCols = steelData.clientReferenceColumns || {};

                            const showHeatNo = clientRefCols.heatNo ?? (
                              steelData.includeHeatNoInReport ??
                              steelObs.some((o) => o.heatNo && String(o.heatNo).trim() !== '')
                            );
                            const showInvoiceNo = clientRefCols.invoiceNo ?? (
                              steelData.includeInvoiceNoInReport ??
                              steelObs.some((o) => o.invoiceNo && String(o.invoiceNo).trim() !== '')
                            );
                            const showVehicleNo = clientRefCols.vehicleNo ?? (
                              steelData.includeVehicleNoInReport ??
                              steelObs.some((o) => o.vehicleNo && String(o.vehicleNo).trim() !== '')
                            );
                            const showBrand = clientRefCols.brand ?? (
                              steelData.includeBrandInReport ??
                              steelObs.some((o) => o.brand && String(o.brand).trim() !== '')
                            );
                            const showGrade = clientRefCols.grade ?? (
                              steelData.includeGradeInReport ??
                              steelObs.some((o) => o.grade && String(o.grade).trim() !== '')
                            );

                            return (
                              <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                <table className="w-full min-w-full text-left text-sm">
                                  <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                    <tr>
                                      <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                      <th className="p-2.5 font-bold whitespace-nowrap">Sample ID</th>
                                      {showHeatNo && (
                                        <th className="p-2.5 font-bold whitespace-nowrap bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300">
                                          Heat/ Lot No.
                                        </th>
                                      )}
                                      {showInvoiceNo && (
                                        <th className="p-2.5 font-bold whitespace-nowrap bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300">
                                          Invoice No.
                                        </th>
                                      )}
                                      {showVehicleNo && (
                                        <th className="p-2.5 font-bold whitespace-nowrap bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300">
                                          Vehicle No.
                                        </th>
                                      )}
                                      {showBrand && (
                                        <th className="p-2.5 font-bold whitespace-nowrap bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300">
                                          Brand
                                        </th>
                                      )}
                                      {showGrade && (
                                        <th className="p-2.5 font-bold whitespace-nowrap bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300">
                                          Grade
                                        </th>
                                      )}
                                      <th className="p-2.5 font-bold text-center whitespace-nowrap">Dia (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300">Yield Stress (N/mm²)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-orange-50 dark:bg-orange-950/30 text-orange-900 dark:text-orange-300">Ultimate Tensile Strength (N/mm²)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">Elongation (%)</th>
                                      <th className="p-2.5 font-bold text-center whitespace-nowrap">Bend</th>
                                      <th className="p-2.5 font-bold text-center whitespace-nowrap">Rebend</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 dark:divide-border">
                                    {steelObs.map((obs, idx) => (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{obs.slNo || idx + 1}</td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">{obs.sampleId || obs.barId || '-'}</td>
                                        {showHeatNo && (
                                          <td className="p-2.5 font-mono text-gray-700 dark:text-foreground bg-blue-50/20 dark:bg-blue-950/10 whitespace-nowrap">
                                            {obs.heatNo || '-'}
                                          </td>
                                        )}
                                        {showInvoiceNo && (
                                          <td className="p-2.5 font-mono text-gray-700 dark:text-foreground bg-blue-50/20 dark:bg-blue-950/10 whitespace-nowrap">
                                            {obs.invoiceNo || '-'}
                                          </td>
                                        )}
                                        {showVehicleNo && (
                                          <td className="p-2.5 font-mono text-gray-700 dark:text-foreground bg-blue-50/20 dark:bg-blue-950/10 whitespace-nowrap">
                                            {obs.vehicleNo || '-'}
                                          </td>
                                        )}
                                        {showBrand && (
                                          <td className="p-2.5 font-medium text-gray-700 dark:text-foreground bg-blue-50/20 dark:bg-blue-950/10 whitespace-nowrap">
                                            {obs.brand || '-'}
                                          </td>
                                        )}
                                        {showGrade && (
                                          <td className="p-2.5 font-medium text-gray-700 dark:text-foreground bg-blue-50/20 dark:bg-blue-950/10 whitespace-nowrap">
                                            {obs.grade || '-'}
                                          </td>
                                        )}
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{obs.nominalDia || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-amber-900 dark:text-amber-300 bg-amber-50/40 dark:bg-amber-950/20">{obs.yieldStress || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-orange-900 dark:text-orange-300 bg-orange-50/40 dark:bg-orange-950/20">{obs.tensileStrength || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-emerald-900 dark:text-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/20">{obs.elongation || '-'}</td>
                                        <td className="p-2.5 text-center">
                                          <Badge variant="outline" className={`text-[10px] ${obs.bendTest === 'NCO' ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800' : 'bg-red-50 text-red-700 border-red-300 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800'}`}>
                                            {obs.bendTest || 'NCO'}
                                          </Badge>
                                        </td>
                                        <td className="p-2.5 text-center">
                                          <Badge variant="outline" className={`text-[10px] ${obs.rebendTest === 'NCO' ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800' : 'bg-red-50 text-red-700 border-red-300 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800'}`}>
                                            {obs.rebendTest || 'NCO'}
                                          </Badge>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {isStructuralSteel && (
                  <div className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full">
                    <div>
                      <div className="flex items-center justify-between mb-0">
                        <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                          {/* Structural Steel Test Data */}
                        </h4>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setStructuralSteelModalCategory(cat)}
                              className="h-8 text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-900/50 dark:text-indigo-300"
                            >
                              <Edit className="w-3 h-3 mr-1" />
                              {testResults[cat]?.StructuralSteelData ? 'Edit Structural Steel Test Data' : 'Enter Structural Steel Test Data'}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            <p className="text-xs">Open Structural Steel Test Input Modal per IS 1608 (Part 1): 2022</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>

                      {!testResults[cat]?.StructuralSteelData ? (
                        <p className="text-xs text-gray-500 dark:text-muted-foreground mb-4">Pending structural steel test input</p>
                      ) : (
                        <div className="space-y-4 mt-3">
                          {/* Summary row */}
                          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-50/60 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-700/50">
                            <div className="flex flex-wrap items-center gap-6">
                              {testResults[cat].StructuralSteelData.avgYieldStress && (
                                <div title="Recorded for testing data only (excluded from final report; only individual results are required)">
                                  <span className="text-[10px] uppercase font-bold text-amber-800 dark:text-amber-400">
                                    Avg Yield Stress
                                  </span>
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-xl font-black text-amber-900 dark:text-amber-300 font-mono">
                                      {testResults[cat].StructuralSteelData.avgYieldStress}
                                    </span>
                                    <span className="text-xs font-bold text-amber-700 dark:text-amber-400">N/mm²</span>
                                  </div>
                                </div>
                              )}
                              {testResults[cat].StructuralSteelData.avgTensileStrength && (
                                <div title="Recorded for testing data only (excluded from final report; only individual results are required)">
                                  <span className="text-[10px] uppercase font-bold text-orange-800 dark:text-orange-400">
                                    Avg Ultimate Tensile Strength
                                  </span>
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-xl font-black text-orange-900 dark:text-orange-300 font-mono">
                                      {testResults[cat].StructuralSteelData.avgUltimateTensileStrength || testResults[cat].StructuralSteelData.avgTensileStrength}
                                    </span>
                                    <span className="text-xs font-bold text-orange-700 dark:text-orange-400">N/mm²</span>
                                  </div>
                                </div>
                              )}
                              {testResults[cat].StructuralSteelData.avgElongation && (
                                <div title="Recorded for testing data only (excluded from final report; only individual results are required)">
                                  <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                                    Avg Elongation
                                  </span>
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-xl font-black text-emerald-900 dark:text-emerald-300 font-mono">
                                      {testResults[cat].StructuralSteelData.avgElongation}
                                    </span>
                                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">%</span>
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="text-right text-[11px] text-gray-500 dark:text-muted-foreground self-end ml-auto flex flex-col items-end gap-1">
                              {(testResults[cat].StructuralSteelData.includeBendInReport || testResults[cat].StructuralSteelData.includeRebendInReport) && (
                                <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-400 bg-emerald-100/70 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-800">
                                  Report includes: {[testResults[cat].StructuralSteelData.includeBendInReport && 'Bend', testResults[cat].StructuralSteelData.includeRebendInReport && 'Rebend'].filter(Boolean).join(' & ')}
                                </span>
                              )}
                              <span className="text-[10px] font-semibold text-amber-800 dark:text-amber-400 bg-amber-100/70 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800">
                                Testing Data Only • Excluded from final report (individual results only)
                              </span>
                              <span>IS 1608 (Part 1) : 2022</span>
                            </div>
                          </div>

                          {/* Observations table */}
                          {testResults[cat].StructuralSteelData.observations?.length > 0 && (() => {
                            const data = testResults[cat].StructuralSteelData;
                            const obsList = data.observations || [];
                            const clientRefCols = data.clientReferenceColumns || {};

                            const showHeatNo = clientRefCols.heatNo ?? (
                              data.includeHeatNoInReport ??
                              obsList.some((o) => o.heatNo && String(o.heatNo).trim() !== '')
                            );
                            const showInvoiceNo = clientRefCols.invoiceNo ?? (
                              data.includeInvoiceNoInReport ??
                              obsList.some((o) => o.invoiceNo && String(o.invoiceNo).trim() !== '')
                            );
                            const showVehicleNo = clientRefCols.vehicleNo ?? (
                              data.includeVehicleNoInReport ??
                              obsList.some((o) => o.vehicleNo && String(o.vehicleNo).trim() !== '')
                            );
                            const showBrand = clientRefCols.brand ?? (
                              data.includeBrandInReport ??
                              obsList.some((o) => o.brand && String(o.brand).trim() !== '')
                            );
                            const showGrade = clientRefCols.grade ?? (
                              data.includeGradeInReport ??
                              obsList.some((o) => o.grade && String(o.grade).trim() !== '')
                            );

                            return (
                              <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                <table className="w-full min-w-full text-left text-sm">
                                  <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground text-xs">
                                    <tr>
                                      <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                      <th className="p-2.5 font-bold whitespace-nowrap">Sample ID</th>
                                      <th className="p-2.5 font-bold whitespace-nowrap bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-300">
                                        Sample Name / Type
                                      </th>
                                      {showHeatNo && (
                                        <th className="p-2.5 font-bold whitespace-nowrap bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300">
                                          Heat/ Lot No.
                                        </th>
                                      )}
                                      {showInvoiceNo && (
                                        <th className="p-2.5 font-bold whitespace-nowrap bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300">
                                          Invoice No.
                                        </th>
                                      )}
                                      {showVehicleNo && (
                                        <th className="p-2.5 font-bold whitespace-nowrap bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300">
                                          Vehicle No.
                                        </th>
                                      )}
                                      {showBrand && (
                                        <th className="p-2.5 font-bold whitespace-nowrap bg-purple-50/50 dark:bg-purple-950/20 text-purple-900 dark:text-purple-300">
                                          Brand
                                        </th>
                                      )}
                                      {showGrade && (
                                        <th className="p-2.5 font-bold whitespace-nowrap bg-amber-50/50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300">
                                          Grade
                                        </th>
                                      )}
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Width (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Thickness (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Area (mm²)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300">Yield Stress (N/mm²)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-orange-50 dark:bg-orange-950/30 text-orange-900 dark:text-orange-300">Ultimate Tensile Strength (N/mm²)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">IGL (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">FGL (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">Elongation (%)</th>
                                      <th className="p-2.5 font-bold text-center whitespace-nowrap">Bend</th>
                                      <th className="p-2.5 font-bold text-center whitespace-nowrap">Rebend</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 dark:divide-border text-xs">
                                    {obsList.map((obs, idx) => (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{obs.slNo || idx + 1}</td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">{obs.sampleId || '-'}</td>
                                        <td className="p-2.5 font-medium text-indigo-900 dark:text-indigo-300 bg-indigo-50/20 dark:bg-indigo-950/10 whitespace-nowrap">
                                          <Badge variant="outline" className="text-[11px] font-sans border-indigo-200 text-indigo-700 dark:border-indigo-800 dark:text-indigo-300">
                                            {obs.sampleType || obs.sampleName || 'MS Plate'}
                                          </Badge>
                                        </td>
                                        {showHeatNo && (
                                          <td className="p-2.5 font-mono text-gray-700 dark:text-foreground bg-blue-50/20 dark:bg-blue-950/10 whitespace-nowrap">
                                            {obs.heatNo || '-'}
                                          </td>
                                        )}
                                        {showInvoiceNo && (
                                          <td className="p-2.5 font-mono text-gray-700 dark:text-foreground bg-blue-50/20 dark:bg-blue-950/10 whitespace-nowrap">
                                            {obs.invoiceNo || '-'}
                                          </td>
                                        )}
                                        {showVehicleNo && (
                                          <td className="p-2.5 font-mono text-gray-700 dark:text-foreground bg-blue-50/20 dark:bg-blue-950/10 whitespace-nowrap">
                                            {obs.vehicleNo || '-'}
                                          </td>
                                        )}
                                        {showBrand && (
                                          <td className="p-2.5 font-medium text-gray-700 dark:text-foreground bg-purple-50/20 dark:bg-purple-950/10 whitespace-nowrap">
                                            {obs.brand || '-'}
                                          </td>
                                        )}
                                        {showGrade && (
                                          <td className="p-2.5 font-medium text-gray-700 dark:text-foreground bg-amber-50/20 dark:bg-amber-950/10 whitespace-nowrap">
                                            {obs.grade || '-'}
                                          </td>
                                        )}
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.width || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.thickness || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-medium text-gray-800 dark:text-foreground">{obs.area || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-amber-900 dark:text-amber-300 bg-amber-50/40 dark:bg-amber-950/20">{obs.yieldStress || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-orange-900 dark:text-orange-300 bg-orange-50/40 dark:bg-orange-950/20">{obs.ultimateTensileStrength || obs.tensileStrength || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-emerald-800 dark:text-emerald-300 bg-emerald-50/20 dark:bg-emerald-950/10">{obs.initialGaugeLength || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.finalGaugeLength || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-emerald-900 dark:text-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/20">{obs.elongation ? `${obs.elongation}%` : '-'}</td>
                                        <td className="p-2.5 text-center">
                                          <Badge variant="outline" className={`text-[10px] ${obs.bendTest === 'NCO' ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800' : 'bg-red-50 text-red-700 border-red-300 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800'}`}>
                                            {obs.bendTest || 'NCO'}
                                          </Badge>
                                        </td>
                                        <td className="p-2.5 text-center">
                                          <Badge variant="outline" className={`text-[10px] ${obs.rebendTest === 'NCO' ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800' : 'bg-red-50 text-red-700 border-red-300 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800'}`}>
                                            {obs.rebendTest || 'NCO'}
                                          </Badge>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {isFineAggregate && (
                  <div className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full">
                    <div>
                      <div className="flex items-center justify-between mb-0">
                        <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                          {/* Fine Aggregate Test Data */}
                        </h4>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFineAggModalCategory(cat)}
                              className="h-8 text-xs"
                            >
                              <Edit className="w-3 h-3 mr-1" />
                              {testResults[cat]?.FineAggData ? 'Edit Fine Aggregate Test Data' : 'Enter Fine Aggregate Test Data'}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-gray-900 text-white border-gray-800">
                            <p className="text-xs">Open Fine Aggregate Test Input Modal per IS 2386</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>

                      {!testResults[cat]?.FineAggData ? (
                        <p className="text-xs text-gray-500 dark:text-muted-foreground mb-4">Pending fine aggregate test input</p>
                      ) : (
                        <div className="space-y-4 mt-3">
                          {/* Summary row */}
                          <div className="flex flex-wrap gap-4 p-4 rounded-xl bg-teal-50/40 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-700/40">
                            {testResults[cat].FineAggData.sieveAnalysis?.finenessModulus && (
                              <div>
                                <span className="text-[10px] uppercase font-bold text-teal-800 dark:text-teal-400">Fineness Modulus</span>
                                <div className="flex items-baseline gap-1">
                                  <span className="text-xl font-black text-teal-900 dark:text-teal-300 font-mono">
                                    {testResults[cat].FineAggData.sieveAnalysis.finenessModulus}
                                  </span>
                                </div>
                              </div>
                            )}
                            {testResults[cat].FineAggData.sgWa?.avgSgSsd && (
                              <div>
                                <span className="text-[10px] uppercase font-bold text-teal-800 dark:text-teal-400">Avg SSD SG</span>
                                <div className="text-xl font-black text-teal-900 dark:text-teal-300 font-mono">
                                  {testResults[cat].FineAggData.sgWa.avgSgSsd}
                                </div>
                              </div>
                            )}
                            {testResults[cat].FineAggData.sgWa?.avgWa && (
                              <div>
                                <span className="text-[10px] uppercase font-bold text-blue-800 dark:text-blue-400">Avg Water Absorption</span>
                                <div className="flex items-baseline gap-1">
                                  <span className="text-xl font-black text-blue-900 dark:text-blue-300 font-mono">
                                    {testResults[cat].FineAggData.sgWa.avgWa}
                                  </span>
                                  <span className="text-xs font-bold text-blue-700 dark:text-blue-400">%</span>
                                </div>
                              </div>
                            )}
                            {testResults[cat].FineAggData.bulkDensity?.avgCompactedBulkDensity && (
                              <div>
                                <span className="text-[10px] uppercase font-bold text-orange-800 dark:text-orange-400">Compacted BD</span>
                                <div className="flex items-baseline gap-1">
                                  <span className="text-xl font-black text-orange-900 dark:text-orange-300 font-mono">
                                    {testResults[cat].FineAggData.bulkDensity.avgCompactedBulkDensity}
                                  </span>
                                  <span className="text-xs font-bold text-orange-700 dark:text-orange-400">kg/L</span>
                                </div>
                              </div>
                            )}
                            {testResults[cat].FineAggData.bulkDensity?.avgLooseBulkDensity && (
                              <div>
                                <span className="text-[10px] uppercase font-bold text-yellow-800 dark:text-yellow-400">Loose BD</span>
                                <div className="flex items-baseline gap-1">
                                  <span className="text-xl font-black text-yellow-900 dark:text-yellow-300 font-mono">
                                    {testResults[cat].FineAggData.bulkDensity.avgLooseBulkDensity}
                                  </span>
                                  <span className="text-xs font-bold text-yellow-700 dark:text-yellow-400">kg/L</span>
                                </div>
                              </div>
                            )}
                            {testResults[cat].FineAggData.siltContent?.siltPct && (
                              <div>
                                <span className="text-[10px] uppercase font-bold text-amber-800 dark:text-amber-400">Silt Content</span>
                                <div className="flex items-baseline gap-1">
                                  <span className="text-xl font-black text-amber-900 dark:text-amber-300 font-mono">
                                    {testResults[cat].FineAggData.siltContent.siltPct}
                                  </span>
                                  <span className="text-xs font-bold text-amber-700 dark:text-amber-400">%</span>
                                </div>
                              </div>
                            )}
                            {testResults[cat].FineAggData.finer75?.finerPct && (
                              <div>
                                <span className="text-[10px] uppercase font-bold text-teal-800 dark:text-teal-400">Percentage finer than 75 Micron</span>
                                <div className="flex items-baseline gap-1">
                                  <span className="text-xl font-black text-teal-900 dark:text-teal-300 font-mono">
                                    {testResults[cat].FineAggData.finer75.finerPct}
                                  </span>
                                  <span className="text-xs font-bold text-teal-700 dark:text-teal-400">%</span>
                                </div>
                              </div>
                            )}
                            <div className="text-right text-[11px] text-gray-500 dark:text-muted-foreground self-end ml-auto">
                              IS 2386 (Parts 1, 2 &amp; 3): 1963 RA 2021
                            </div>
                          </div>

                          {/* Sieve analysis table */}
                          {testResults[cat].FineAggData.sieveAnalysis?.rows?.length > 0 && (
                            <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                              <table className="w-full min-w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                  <tr>
                                    <th className="p-2.5 font-bold min-w-[120px] whitespace-nowrap">IS Sieve</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap">Wt Retained (g)</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap">Cum. Retained (g)</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap bg-teal-50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-300">Cum % Retained</th>
                                    <th className="p-2.5 font-bold text-right whitespace-nowrap bg-teal-100/60 dark:bg-teal-900/30 text-teal-900 dark:text-teal-200">% Passing</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-border">
                                  {testResults[cat].FineAggData.sieveAnalysis.rows.map((row, idx) => (
                                    <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                      <td className="p-2.5 font-semibold text-gray-700 dark:text-foreground">{row.sieve}</td>
                                      <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground">{row.weightRetained}</td>
                                      <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground">{row.cumulativeRetained}</td>
                                      <td className="p-2.5 text-right font-mono text-teal-800 dark:text-teal-300 bg-teal-50/40 dark:bg-teal-950/20">{row.cumulativePctRetained}</td>
                                      <td className="p-2.5 text-right font-mono font-bold text-teal-900 dark:text-teal-200 bg-teal-100/40 dark:bg-teal-900/20">{row.pctPassing}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {isSolidHollowBlocks && (() => {
                  const solidHollowData = testResults[cat]?.SolidHollowBlocksData || testResults[cat]?.BlocksData;
                  return (
                    <div className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full">
                      <div>
                        <div className="flex items-center justify-between mb-0">
                          <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                            {/* Solid / Hollow Blocks Test Data */}
                          </h4>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button variant="outline" size="sm" onClick={() => setSolidHollowBlocksModalCategory(cat)} className="h-8 text-xs">
                                <Edit className="w-3 h-3 mr-1" />
                                {solidHollowData ? 'Edit Solid/Hollow Blocks Test Data' : 'Enter Solid/Hollow Blocks Test Data'}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-gray-900 text-white border-gray-800">
                              <p className="text-xs">Open Solid/Hollow Blocks Test Input Modal per IS 2185 (Part 1)</p>
                            </TooltipContent>
                          </Tooltip>
                        </div>

                        {!solidHollowData ? (
                          <p className="text-xs text-gray-500 dark:text-muted-foreground mb-4">Pending solid/hollow blocks test input</p>
                        ) : (
                          <div className="space-y-4 mt-3">
                            {/* Summary row */}
                            <div className="flex flex-wrap gap-4 p-4 rounded-xl bg-stone-50/40 dark:bg-stone-900/20 border border-stone-200 dark:border-stone-700/40">
                              {solidHollowData.sampleName && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">Sample</span>
                                  <div className="text-sm font-semibold text-gray-800 dark:text-foreground">
                                    {solidHollowData.sampleName}
                                  </div>
                                </div>
                              )}
                              {solidHollowData.grade && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">Grade</span>
                                  <div className="text-sm font-semibold text-gray-800 dark:text-foreground">
                                    {solidHollowData.grade}
                                  </div>
                                </div>
                              )}
                              {solidHollowData.compressiveStrength?.avgCompressiveStrength && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-red-800 dark:text-red-400">Avg Comp. Strength</span>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-black text-red-900 dark:text-red-300 font-mono">
                                      {solidHollowData.compressiveStrength.avgCompressiveStrength}
                                    </span>
                                    <span className="text-xs font-bold text-red-700 dark:text-red-400">N/mm²</span>
                                  </div>
                                </div>
                              )}
                              {solidHollowData.waterAbsorption?.avgWaterAbsorption && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-blue-800 dark:text-blue-400">Avg Water Absorption</span>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-black text-blue-900 dark:text-blue-300 font-mono">
                                      {solidHollowData.waterAbsorption.avgWaterAbsorption}
                                    </span>
                                    <span className="text-xs font-bold text-blue-700 dark:text-blue-400">%</span>
                                  </div>
                                </div>
                              )}
                              {solidHollowData.blockDensity?.avgBlockDensity && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-orange-800 dark:text-orange-400">Avg Block Density</span>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-black text-orange-900 dark:text-orange-300 font-mono">
                                      {solidHollowData.blockDensity.avgBlockDensity}
                                    </span>
                                    <span className="text-xs font-bold text-orange-700 dark:text-orange-400">kg/m³</span>
                                  </div>
                                </div>
                              )}
                              <div className="text-right text-[11px] text-gray-500 dark:text-muted-foreground self-end ml-auto">
                                IS 2185 (Part 1): 2005 RA 2020
                              </div>
                            </div>

                            {/* Compressive strength table */}
                            {solidHollowData.compressiveStrength?.observations?.length > 0 && (
                              <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                <table className="w-full min-w-full text-left text-sm">
                                  <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                    <tr>
                                      <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                      <th className="p-2.5 font-bold whitespace-nowrap">Identification</th>
                                      <th className="p-2.5 font-bold text-center whitespace-nowrap">L (mm)</th>
                                      <th className="p-2.5 font-bold text-center whitespace-nowrap">B (mm)</th>
                                      <th className="p-2.5 font-bold text-center whitespace-nowrap">H (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Area (mm²)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Load (kN)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-300">σ (N/mm²)</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 dark:divide-border">
                                    {solidHollowData.compressiveStrength.observations.map((obs, idx) => (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{obs.slNo || idx + 1}</td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">{obs.blockId || '-'}</td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{obs.length || '-'}</td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{obs.width || '-'}</td>
                                        <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground">{obs.height || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.area || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground">{obs.load || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-red-900 dark:text-red-300 bg-red-50/40 dark:bg-red-950/20">{obs.strength || '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
                {isPaverBlock && (() => {
                  const paverData = testResults[cat]?.PaverBlockData;
                  return (
                    <div className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full">
                      <div>
                        <div className="flex items-center justify-between mb-0">
                          <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                            {/* Paver Block Test Data */}
                          </h4>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPaverBlockModalCategory(cat)}
                                className="h-8 text-xs"
                              >
                                <Edit className="w-3 h-3 mr-1" />
                                {paverData ? 'Edit Paver Block Test Data' : 'Enter Paver Block Test Data'}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-gray-900 text-white border-gray-800">
                              <p className="text-xs">Open Paver Block Test Input Modal per IS 15658 : 2021</p>
                            </TooltipContent>
                          </Tooltip>
                        </div>

                        {!paverData ? (
                          <p className="text-xs text-gray-500 dark:text-muted-foreground mb-4">Pending paver block test input</p>
                        ) : (
                          <div className="space-y-4 mt-3">
                            {/* Summary row */}
                            <div className="flex flex-wrap gap-4 p-4 rounded-xl bg-stone-50/40 dark:bg-stone-900/20 border border-stone-200 dark:border-stone-700/40">
                              {paverData.shapeOfPaver && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">Shape</span>
                                  <div className="text-sm font-semibold text-gray-800 dark:text-foreground font-mono">
                                    {paverData.shapeOfPaver}
                                  </div>
                                </div>
                              )}
                              {paverData.blockType && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">Edge / Type</span>
                                  <div className="text-sm font-semibold text-gray-800 dark:text-foreground capitalize">
                                    {paverData.blockType === 'chamfered' ? 'Arris / Chamfered' : 'Plain block'}
                                  </div>
                                </div>
                              )}
                              {paverData.avgCorrectedStrength && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">Mean Corrected Strength</span>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-black text-emerald-900 dark:text-emerald-300 font-mono">
                                      {paverData.avgCorrectedStrength}
                                    </span>
                                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">N/mm² (MPa)</span>
                                  </div>
                                </div>
                              )}
                              {paverData.avgCompStrength && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">Uncorrected Avg</span>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-base font-bold text-gray-700 dark:text-gray-300 font-mono">
                                      {paverData.avgCompStrength}
                                    </span>
                                    <span className="text-xs text-gray-500">N/mm²</span>
                                  </div>
                                </div>
                              )}
                              {paverData.avgWaterAbsorption && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-blue-800 dark:text-blue-400">Mean Water Absorption</span>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-black text-blue-900 dark:text-blue-300 font-mono">
                                      {paverData.avgWaterAbsorption}
                                    </span>
                                    <span className="text-xs font-bold text-blue-700 dark:text-blue-400">%</span>
                                  </div>
                                </div>
                              )}
                              <div className="text-right text-[11px] text-gray-500 dark:text-muted-foreground self-end ml-auto font-mono">
                                {paverData.standard || 'IS 15658 : 2021'}
                              </div>
                            </div>

                            {/* Compressive Strength Table */}
                            {paverData.compressive?.rows?.length > 0 && (
                              <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                <div className="p-2.5 px-3 bg-stone-50/70 dark:bg-muted/30 border-b flex items-center justify-between text-xs">
                                  <span className="font-bold text-gray-800 dark:text-foreground">
                                    Compressive Strength Test (IS 15658 Table 5)
                                  </span>
                                  <span className="text-emerald-700 dark:text-emerald-400 font-mono font-bold">
                                    Avg: {paverData.avgCorrectedStrength} N/mm²
                                  </span>
                                </div>
                                <table className="w-full min-w-full text-left text-sm">
                                  <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                    <tr>
                                      <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                      <th className="p-2.5 font-bold whitespace-nowrap">Identification</th>
                                      {paverData.blockType === 'chamfered' ? (
                                        <>
                                          <th className="p-2.5 font-bold text-right whitespace-nowrap">msp</th>
                                          <th className="p-2.5 font-bold text-right whitespace-nowrap">mstd</th>
                                        </>
                                      ) : (
                                        <>
                                          <th className="p-2.5 font-bold text-right whitespace-nowrap">L (mm)</th>
                                          <th className="p-2.5 font-bold text-right whitespace-nowrap">W(mm)</th>
                                        </>
                                      )}
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">T(mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Area (mm²)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Load (kN)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Compressive Strength (N/mm²)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Factor</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">Corr. Comp. Strength (N/mm²)</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 dark:divide-border">
                                    {paverData.compressive.rows.map((obs, idx) => (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{idx + 1}</td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap">{obs.sampleId || `R${idx + 1}`}</td>
                                        {paverData.blockType === 'chamfered' ? (
                                          <>
                                            <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.msp || '-'}</td>
                                            <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.mstd || '-'}</td>
                                          </>
                                        ) : (
                                          <>
                                            <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.length || '-'}</td>
                                            <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.width || obs.breadth || '-'}</td>
                                          </>
                                        )}
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.thickness || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.areaFormatted || obs.area || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.failureLoadKn || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.compStrengthFormatted || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-indigo-700 dark:text-indigo-300 whitespace-nowrap">{obs.correctionFactor ? obs.correctionFactor.toFixed(2) : '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-emerald-900 dark:text-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/20 whitespace-nowrap">{obs.correctedStrengthFormatted || '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* Water Absorption Table */}
                            {paverData.waterAbsorption?.rows?.length > 0 && (
                              <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                <div className="p-2.5 px-3 bg-stone-50/70 dark:bg-muted/30 border-b flex items-center justify-between text-xs">
                                  <span className="font-bold text-gray-800 dark:text-foreground">
                                    Water Absorption Test (IS 15658 Annex D)
                                  </span>
                                  <span className="text-blue-700 dark:text-blue-400 font-mono font-bold">
                                    Avg: {paverData.avgWaterAbsorption}%
                                  </span>
                                </div>
                                <table className="w-full min-w-full text-left text-sm">
                                  <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                    <tr>
                                      <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                      <th className="p-2.5 font-bold whitespace-nowrap">Identification</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">L (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">W(mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">T(mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Wet Mass (kg)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Dry Mass (kg)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-blue-50 dark:bg-blue-950/30 text-blue-900 dark:text-blue-300">Water Absorption (%)</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 dark:divide-border">
                                    {paverData.waterAbsorption.rows.map((obs, idx) => (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{idx + 1}</td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap">{obs.sampleId || `R${idx + 1}`}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.length || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.width || obs.breadth || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.thickness || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.wetMassKg || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.dryMassKg || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-blue-900 dark:text-blue-300 bg-blue-50/40 dark:bg-blue-950/20 whitespace-nowrap">{obs.waterAbsorptionFormatted ? `${obs.waterAbsorptionFormatted}%` : '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
                {isAacBlock && (() => {
                  const aacData = testResults[cat]?.AacBlockData;
                  return (
                    <div className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full">
                      <div>
                        <div className="flex items-center justify-between mb-0">
                          <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                            {/* AAC Block Test Data */}
                          </h4>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setAacBlockModalCategory(cat)}
                                className="h-8 text-xs"
                              >
                                <Edit className="w-3 h-3 mr-1" />
                                {aacData ? 'Edit AAC Block Test Data' : 'Enter AAC Block Test Data'}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-gray-900 text-white border-gray-800">
                              <p className="text-xs">Open AAC Block Test Input Modal per IS 6441 / IS 6598</p>
                            </TooltipContent>
                          </Tooltip>
                        </div>

                        {!aacData ? (
                          <p className="text-xs text-gray-500 dark:text-muted-foreground mb-4">Pending AAC block test input</p>
                        ) : (
                          <div className="space-y-4 mt-3">
                            {/* Summary row */}
                            <div className="flex flex-wrap gap-4 p-4 rounded-xl bg-stone-50/40 dark:bg-stone-900/20 border border-stone-200 dark:border-stone-700/40">
                              {aacData.sampleName && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">Sample</span>
                                  <div className="text-sm font-semibold text-gray-800 dark:text-foreground font-mono">
                                    {aacData.sampleName}
                                  </div>
                                </div>
                              )}
                              {aacData.grade && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-muted-foreground">Grade / Class</span>
                                  <div className="text-sm font-semibold text-gray-800 dark:text-foreground">
                                    {aacData.grade}
                                  </div>
                                </div>
                              )}
                              {aacData.compressive?.avgCompressiveStrength && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-teal-800 dark:text-teal-400">Avg Comp. Strength</span>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-black text-teal-900 dark:text-teal-300 font-mono">
                                      {aacData.compressive.avgCompressiveStrength}
                                    </span>
                                    <span className="text-xs font-bold text-teal-700 dark:text-teal-400">N/mm²</span>
                                  </div>
                                </div>
                              )}
                              {aacData.waterAbsorption?.avgWaterAbsorption && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-blue-800 dark:text-blue-400">Avg Water Absorption</span>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-black text-blue-900 dark:text-blue-300 font-mono">
                                      {aacData.waterAbsorption.avgWaterAbsorption}
                                    </span>
                                    <span className="text-xs font-bold text-blue-700 dark:text-blue-400">%</span>
                                  </div>
                                </div>
                              )}
                              {aacData.density?.avgDensity && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-orange-800 dark:text-orange-400">Avg Bulk Density</span>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-black text-orange-900 dark:text-orange-300 font-mono">
                                      {aacData.density.avgDensity}
                                    </span>
                                    <span className="text-xs font-bold text-orange-700 dark:text-orange-400">kg/m³</span>
                                  </div>
                                </div>
                              )}
                              {aacData.moistureContent?.avgMoistureContent && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-purple-800 dark:text-purple-400">Avg Moisture Content</span>
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-black text-purple-900 dark:text-purple-300 font-mono">
                                      {aacData.moistureContent.avgMoistureContent}
                                    </span>
                                    <span className="text-xs font-bold text-purple-700 dark:text-purple-400">%</span>
                                  </div>
                                </div>
                              )}
                              <div className="text-right text-[11px] text-gray-500 dark:text-muted-foreground self-end ml-auto font-mono">
                                IS 6441 / IS 6598
                              </div>
                            </div>

                            {/* 1. Compressive Strength Table */}
                            {aacData.compressive?.observations?.length > 0 && (
                              <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                <div className="p-2.5 px-3 bg-teal-50/70 dark:bg-teal-950/30 border-b flex items-center justify-between text-xs">
                                  <span className="font-bold text-gray-800 dark:text-foreground">
                                    Compressive Strength Test (IS 6441 Part 5: 1972 RA 2012)
                                  </span>
                                  <span className="text-teal-700 dark:text-teal-400 font-mono font-bold">
                                    Avg: {aacData.compressive.avgCompressiveStrength} N/mm²
                                  </span>
                                </div>
                                <table className="w-full min-w-full text-left text-sm">
                                  <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                    <tr>
                                      <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                      <th className="p-2.5 font-bold whitespace-nowrap">Specimen ID</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">L (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">B (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">H (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Area (mm²)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Load (kN)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-teal-50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-300">Compressive Strength (N/mm²)</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 dark:divide-border">
                                    {aacData.compressive.observations.map((obs, idx) => (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{idx + 1}</td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap">{obs.specimenId || `Specimen ${idx + 1}`}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.length || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.breadth || obs.width || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.height || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.area || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.load || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-teal-900 dark:text-teal-300 bg-teal-50/40 dark:bg-teal-950/20 whitespace-nowrap">{obs.strength || '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* 2. Water Absorption Table */}
                            {aacData.waterAbsorption?.observations?.length > 0 && (
                              <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                <div className="p-2.5 px-3 bg-blue-50/70 dark:bg-blue-950/30 border-b flex items-center justify-between text-xs">
                                  <span className="font-bold text-gray-800 dark:text-foreground">
                                    Water Absorption Test (IS 6598: 1972)
                                  </span>
                                  <span className="text-blue-700 dark:text-blue-400 font-mono font-bold">
                                    Avg: {aacData.waterAbsorption.avgWaterAbsorption}%
                                  </span>
                                </div>
                                <table className="w-full min-w-full text-left text-sm">
                                  <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                    <tr>
                                      <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                      <th className="p-2.5 font-bold whitespace-nowrap">Specimen ID</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Size (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Wet Mass (A) g</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Oven Dry Mass (B) g</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-blue-50 dark:bg-blue-950/30 text-blue-900 dark:text-blue-300">Water Absorption (%)</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 dark:divide-border">
                                    {aacData.waterAbsorption.observations.map((obs, idx) => (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{idx + 1}</td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap">{obs.specimenId || `Specimen ${idx + 1}`}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.specimenSize || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.wetMass || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.dryMass || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-blue-900 dark:text-blue-300 bg-blue-50/40 dark:bg-blue-950/20 whitespace-nowrap">{obs.waterAbsorption ? `${obs.waterAbsorption}%` : '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* 3. Bulk Density Table */}
                            {aacData.density?.observations?.length > 0 && (
                              <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                <div className="p-2.5 px-3 bg-orange-50/70 dark:bg-orange-950/30 border-b flex items-center justify-between text-xs">
                                  <span className="font-bold text-gray-800 dark:text-foreground">
                                    Bulk Density Test (IS 6441 Part 1: 1972 Clause 5.1.1)
                                  </span>
                                  <span className="text-orange-700 dark:text-orange-400 font-mono font-bold">
                                    Avg: {aacData.density.avgDensity} kg/m³
                                  </span>
                                </div>
                                <table className="w-full min-w-full text-left text-sm">
                                  <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                    <tr>
                                      <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                      <th className="p-2.5 font-bold whitespace-nowrap">Specimen ID</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">L (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">B (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">H (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Volume (m³)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Weight (kg)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-orange-50 dark:bg-orange-950/30 text-orange-900 dark:text-orange-300">Density (kg/m³)</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 dark:divide-border">
                                    {aacData.density.observations.map((obs, idx) => (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{idx + 1}</td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap">{obs.specimenId || `Specimen ${idx + 1}`}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.length || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.breadth || obs.width || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.height || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.volume || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.weight || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-orange-900 dark:text-orange-300 bg-orange-50/40 dark:bg-orange-950/20 whitespace-nowrap">{obs.density || '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* 4. Moisture Content Table */}
                            {aacData.moistureContent?.observations?.length > 0 && (
                              <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                <div className="p-2.5 px-3 bg-purple-50/70 dark:bg-purple-950/30 border-b flex items-center justify-between text-xs">
                                  <span className="font-bold text-gray-800 dark:text-foreground">
                                    Moisture Content Test (IS 6441 Part 1: 1972 Clause 5.2.1)
                                  </span>
                                  <span className="text-purple-700 dark:text-purple-400 font-mono font-bold">
                                    Avg: {aacData.moistureContent.avgMoistureContent}%
                                  </span>
                                </div>
                                <table className="w-full min-w-full text-left text-sm">
                                  <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                    <tr>
                                      <th className="p-2.5 font-bold text-center w-14 whitespace-nowrap">#</th>
                                      <th className="p-2.5 font-bold whitespace-nowrap">Specimen ID</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Size (mm)</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Sample Weight (A) g</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap">Oven Dry Mass (B) g</th>
                                      <th className="p-2.5 font-bold text-right whitespace-nowrap bg-purple-50 dark:bg-purple-950/30 text-purple-900 dark:text-purple-300">Moisture Content (%)</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 dark:divide-border">
                                    {aacData.moistureContent.observations.map((obs, idx) => (
                                      <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-muted/30">
                                        <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">{idx + 1}</td>
                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap">{obs.specimenId || `Specimen ${idx + 1}`}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">{obs.specimenSize || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.wetMass || '-'}</td>
                                        <td className="p-2.5 text-right font-mono text-gray-700 dark:text-foreground whitespace-nowrap">{obs.dryMass || '-'}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-purple-900 dark:text-purple-300 bg-purple-50/40 dark:bg-purple-950/20 whitespace-nowrap">{obs.moistureContent ? `${obs.moistureContent}%` : '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
                {isRegular && !isFieldTest && (
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-gray-800 dark:text-foreground">
                      {materialName || cat} Test Data
                    </h4>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedCategory(cat)}
                          className="h-8 text-xs font-semibold"
                        >
                          <Edit className="w-3 h-3 mr-1" />
                          Edit {materialName || cat} Test Data
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent className="bg-gray-900 text-white border-gray-800">
                        <p className="text-xs">Open data entry form for {materialName || cat}</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 ">
                  {isGeotech && (
                    <div className="bg-white p-6 rounded-none border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full md:col-span-2 lg:col-span-3">
                      <div>
                        <div className="flex items-center justify-between mb-0">
                          <h4 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                            {/* Geotechnical Data */}
                          </h4>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedCategory(cat)}
                                className="h-8 text-xs"
                              >
                                <Edit className="w-3 h-3 mr-1" />
                                Edit {materialName || cat} Test Data
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-gray-900 text-white border-gray-800">
                              <p className="text-xs">
                                Open data entry form for {materialName || cat}
                              </p>
                            </TooltipContent>
                          </Tooltip>
                        </div>
                        {!testResults[cat]?.['GeotechData'] ||
                        Object.keys(testResults[cat]?.['GeotechData'] || {}).length === 0 ? (
                          <p className="text-xs text-gray-500 mb-4">Pending geotechnical input</p>
                        ) : (
                          <div className="space-y-8 mt-4">
                            {(() => {
                              const geotechData = testResults[cat]?.['GeotechData'] || {};
                              const categoryName = materials.find((m) => String(m.id) === String(cat))?.name || cat;
                              const catLower = categoryName?.toLowerCase().trim();
                              const isRockCategory = catLower === 'rock';
                              const isSoilAndRockCategory = catLower === 'soil and rock' || catLower === 'soil & rock';
                              const showRockTests = isRockCategory || isSoilAndRockCategory;
                              const showSoilCbr = !isRockCategory;
                              const {
                                boreholeLogs = [],
                                maxDepths = [],
                                latitudes = [],
                                longitudes = [],
                                startDates = [],
                                completionDates = [],
                                gwtValues = [],
                                locations = [],
                                structureTypes = [],
                                labTestResults = [],
                                sbcDetails = [],
                                grainSizeAnalysis = [],
                              } = geotechData;
                              const processedBoreholeLogs = boreholeLogs.map((bh, idx) => {
                                const newBh = [...bh];
                                newBh.maxDepth = maxDepths[idx] || bh.maxDepth || '';
                                return newBh;
                              });

                              return (
                                <>
                                  {/* Borehole Logs Table */}
                                  {processedBoreholeLogs.some((bh) => bh.length > 0) && (
                                    <div className="space-y-3">
                                      <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                        <FlaskConical className="w-3 h-3 text-primary" /> Borehole
                                        Logs
                                      </h5>
                                      <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                        <table className="w-full min-w-full text-left text-sm">
                                          <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                            <tr>
                                              <th className="p-2.5 font-bold text-center w-20 whitespace-nowrap">
                                                BH
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Max Depth of Exploration (m)
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Latitude
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Longitude
                                              </th>
                                              {!isRockCategory && (
                                                <>
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    Start Date
                                                  </th>
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    Completion Date
                                                  </th>
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    G.W.T (m)
                                                  </th>
                                                </>
                                              )}
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Location
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Type of Structure
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap text-center">
                                                From (m)
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap text-center">
                                                To (m)
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap text-center">
                                                Sampling
                                              </th>
                                              <th className="p-2.5 font-bold">
                                                Soil Type
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                SPT N Values (15/30/45)
                                              </th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-100 dark:divide-border">
                                            {boreholeLogs.map((bh, bhIdx) =>
                                              bh.map((d, dIdx) => (
                                                <tr
                                                  key={`bh-${bhIdx}-${dIdx}`}
                                                  className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors"
                                                >
                                                  <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">
                                                    BH-{bhIdx + 1}
                                                  </td>
                                                  <td className="p-2.5 font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">
                                                    {maxDepths[bhIdx] || '-'}
                                                  </td>
                                                  <td className="p-2.5 font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">
                                                    {latitudes[bhIdx] || '-'}
                                                  </td>
                                                  <td className="p-2.5 font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">
                                                    {longitudes[bhIdx] || '-'}
                                                  </td>
                                                  {!isRockCategory && (
                                                    <>
                                                      <td className="p-2.5 font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">
                                                        {startDates[bhIdx] || '-'}
                                                      </td>
                                                      <td className="p-2.5 font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">
                                                        {completionDates[bhIdx] || '-'}
                                                      </td>
                                                      <td className="p-2.5 font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">
                                                        {gwtValues[bhIdx] || '-'}
                                                      </td>
                                                    </>
                                                  )}
                                                  <td className="p-2.5 text-gray-700 dark:text-muted-foreground">
                                                    {locations[bhIdx] || '-'}
                                                  </td>
                                                  <td className="p-2.5 text-gray-700 dark:text-muted-foreground">
                                                    {structureTypes[bhIdx] || '-'}
                                                  </td>
                                                  <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap text-center">
                                                    {d.fromDepth ?? d.depth ?? '-'}
                                                  </td>
                                                  <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap text-center">
                                                    {d.toDepth ?? '-'}
                                                  </td>
                                                  <td className="p-2.5 text-center whitespace-nowrap">
                                                    <Badge
                                                      variant="outline"
                                                      className="text-[10px] font-bold py-0 h-5"
                                                    >
                                                      {d.natureOfSampling || '-'}
                                                    </Badge>
                                                  </td>
                                                  <td
                                                    className="p-2.5 font-medium text-gray-800 dark:text-foreground"
                                                    title={d.soilType}
                                                  >
                                                    {d.soilType || '-'}
                                                  </td>
                                                  <td className="p-2.5 font-mono text-gray-700 dark:text-foreground whitespace-nowrap">
                                                    {d.natureOfSampling === 'Core'
                                                      ? `- (CR: ${d.coreRecovery || '-'}%, RQD: ${d.rqd || '-'}%)`
                                                      : `${d.spt1 || '-'}/${d.spt2 || '-'}/${d.spt3 || '-'}`}
                                                  </td>
                                                </tr>
                                              ))
                                            )}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  )}

                                  {/* Lab Test Results Table */}
                                  {labTestResults.some((bh) => bh.length > 0) && (
                                    <div className="space-y-3">
                                      <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                        <Beaker className="w-3 h-3 text-blue-500" /> Lab Test
                                        Results
                                      </h5>
                                      <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                        <table className="w-full min-w-full text-left text-sm">
                                          <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                            <tr>
                                              <th className="p-2.5 font-bold text-center w-20 whitespace-nowrap">
                                                BH
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Depth
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Density/Moist.
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Grain Size (G/S/SC)
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Atterberg (LL/PL/PI)
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                SG/FSI
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Shrinkage (SL/R)
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Compaction (MDD/OMC)
                                              </th>
                                              {showSoilCbr && (
                                                <th className="p-2.5 font-bold whitespace-nowrap">
                                                  Lab CBR (%)
                                                </th>
                                              )}
                                              {showRockTests && (
                                                <>
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    Point Load (MPa)
                                                  </th>
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    UCS (MPa)
                                                  </th>
                                                </>
                                              )}
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-100 dark:divide-border">
                                            {labTestResults.map((bh, bhIdx) =>
                                              bh.map((d, dIdx) => (
                                                <tr
                                                  key={`lab-${bhIdx}-${dIdx}`}
                                                  className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors"
                                                >
                                                  <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">
                                                    BH-{bhIdx + 1}
                                                  </td>
                                                  <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">
                                                    {d.depth || '-'}
                                                  </td>
                                                  <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                    {d.bulkDensity || '-'}/
                                                    {d.moistureContent && d.moistureContent !== '-' ? `${d.moistureContent}%` : '-'}
                                                    {d.containerNo && d.containerNo !== '-' && (
                                                      <span
                                                        className="ml-1 text-[10px] text-gray-400 block cursor-help"
                                                        title={`Cont: #${d.containerNo}, w₁=${d.w1 || '-'}g, w₂=${d.w2 || '-'}g, w₃=${d.w3 || '-'}g (w₄=${d.w4 || '-'}g, w₅=${d.w5 || '-'}g)`}
                                                      >
                                                        (Cont: #{d.containerNo})
                                                      </span>
                                                    )}
                                                  </td>
                                                  <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                    {d.grainSizeDistribution?.gravel || '-'}/
                                                    {d.grainSizeDistribution?.sand || '-'}/
                                                    {d.grainSizeDistribution?.siltAndClay || '-'}
                                                  </td>
                                                  <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                    <div>
                                                      {d.atterbergLimits?.liquidLimit || '-'}/
                                                      {d.atterbergLimits?.plasticLimit || '-'}/
                                                      {d.atterbergLimits?.plasticityIndex || '-'}
                                                    </div>
                                                    {d.atterbergData?.method && (
                                                      <span
                                                        className="text-[10px] text-primary block cursor-help font-medium"
                                                        title={`Method: ${d.atterbergData.method === 'casagrande' ? 'Casagrande Apparatus' : 'Cone Penetration'}`}
                                                      >
                                                        ({d.atterbergData.method === 'casagrande' ? 'Casagrande' : 'Cone Pen'})
                                                      </span>
                                                    )}
                                                  </td>
                                                  <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                    <div>
                                                      <span>{d.specificGravity || '-'}</span>/
                                                      <span>{d.freeSwellIndex && d.freeSwellIndex !== '-' ? `${d.freeSwellIndex}%` : '-'}</span>
                                                    </div>
                                                    {d.specificGravityTrials?.averageSg && d.specificGravityTrials?.averageSg !== '-' && (
                                                      <span
                                                        className={`text-[10px] block cursor-help ${
                                                          d.specificGravityTrials?.isDiffExceeded
                                                            ? 'text-amber-600 font-semibold'
                                                            : 'text-gray-400'
                                                        }`}
                                                        title={`SG₁=${d.specificGravityTrials?.t1?.sg || '-'}, SG₂=${d.specificGravityTrials?.t2?.sg || '-'}, Diff=${d.specificGravityTrials?.diff || '-'}${
                                                          d.specificGravityTrials?.isDiffExceeded ? ' (⚠️ Difference > 0.03)' : ''
                                                        }`}
                                                      >
                                                        (SG: {d.specificGravityTrials?.averageSg})
                                                      </span>
                                                    )}
                                                    {d.freeSwellIndexTrials?.averageFsi && d.freeSwellIndexTrials?.averageFsi !== '-' && (
                                                      <span
                                                        className="text-[10px] text-purple-600 block cursor-help font-medium"
                                                        title={`FSI₁=${d.freeSwellIndexTrials?.t1?.fsi || '-'}%, FSI₂=${d.freeSwellIndexTrials?.t2?.fsi || '-'}% (Avg: ${d.freeSwellIndexTrials?.averageFsi}%${
                                                          d.freeSwellIndexTrials?.expansiveness ? `, ${d.freeSwellIndexTrials.expansiveness} Swell` : ''
                                                        })`}
                                                      >
                                                        (FSI: {d.freeSwellIndexTrials?.averageFsi}%{d.freeSwellIndexTrials?.expansiveness ? ` • ${d.freeSwellIndexTrials.expansiveness}` : ''})
                                                      </span>
                                                    )}
                                                  </td>
                                                  <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                    <div>
                                                      {d.shrinkageLimit ? (
                                                        <span>
                                                          {String(d.shrinkageLimit).endsWith('%') ? d.shrinkageLimit : `${d.shrinkageLimit}%`}
                                                          {d.shrinkageRatio ? ` (R: ${d.shrinkageRatio})` : ''}
                                                        </span>
                                                      ) : (
                                                        '-'
                                                      )}
                                                    </div>
                                                  </td>
                                                  <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                    <div className="space-y-0.5">
                                                      {d.lightCompaction?.mdd && (
                                                        <div className="text-amber-700 dark:text-amber-300">
                                                          <span className="font-semibold">L:</span> {d.lightCompaction.mdd} g/cc, {d.lightCompaction.omc}%
                                                        </div>
                                                      )}
                                                      {d.heavyCompaction?.mdd && (
                                                        <div className="text-purple-700 dark:text-purple-300">
                                                          <span className="font-semibold">H:</span> {d.heavyCompaction.mdd} g/cc, {d.heavyCompaction.omc}%
                                                        </div>
                                                      )}
                                                      {!d.lightCompaction?.mdd && !d.heavyCompaction?.mdd && <span>-</span>}
                                                    </div>
                                                  </td>
                                                  {showSoilCbr && (
                                                    <>
                                                      <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                        {d.labCbr?.reportedCbr ? (
                                                          <div className="text-blue-700 dark:text-blue-300 font-medium">
                                                            <span>{d.labCbr.reportedCbr}%</span>
                                                            {d.labCbr.condition && (
                                                              <span className="text-[10px] text-gray-400 block">
                                                                ({d.labCbr.condition})
                                                              </span>
                                                            )}
                                                          </div>
                                                        ) : (
                                                          '-'
                                                        )}
                                                      </td>
                                                    </>
                                                  )}
                                                  {showRockTests && (
                                                    <>
                                                      <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                        {d.pointLoadIndex?.reportedPli ? (
                                                          <div className="text-emerald-700 dark:text-emerald-300 font-medium">
                                                            <span>{d.pointLoadIndex.reportedPli} MPa</span>
                                                            {d.pointLoadIndex.testingType && (
                                                              <span
                                                                className="text-[10px] text-gray-400 block cursor-help"
                                                                title={`Point Load Index: ${d.pointLoadIndex.reportedPli} MPa (${d.pointLoadIndex.testingType}, Avg: ${d.pointLoadIndex.avgPli || '-'} MPa, Specimens: ${d.pointLoadIndex.observations?.length || 0})`}
                                                              >
                                                                ({d.pointLoadIndex.testingType})
                                                              </span>
                                                            )}
                                                          </div>
                                                        ) : (
                                                          '-'
                                                        )}
                                                      </td>
                                                      <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                        {d.ucs?.reportedUcs ? (
                                                          <div className="text-blue-700 dark:text-blue-300 font-medium">
                                                            <span>{d.ucs.reportedUcs} MPa</span>
                                                            {d.ucs.testingType && (
                                                              <span
                                                                className="text-[10px] text-gray-400 block cursor-help"
                                                                title={`UCS: ${d.ucs.reportedUcs} MPa (${d.ucs.testingType}, Avg: ${d.ucs.avgUcs || '-'} MPa, Specimens: ${d.ucs.observations?.length || 0})`}
                                                              >
                                                                ({d.ucs.testingType})
                                                              </span>
                                                            )}
                                                          </div>
                                                        ) : (
                                                          '-'
                                                        )}
                                                      </td>
                                                    </>
                                                  )}
                                                </tr>
                                              ))
                                            )}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  )}

                                  {/* SBC Details Table */}
                                  {(() => {
                                    const normalizedSbcDetails = [];
                                    (sbcDetails || []).forEach((bhSbc, bhIdx) => {
                                      if (Array.isArray(bhSbc)) {
                                        bhSbc.forEach((entry, entryIdx) => {
                                          if (entry && Object.keys(entry).length > 0) {
                                            normalizedSbcDetails.push({
                                              d: entry,
                                              bhIdx,
                                              entryIdx,
                                            });
                                          }
                                        });
                                      } else if (bhSbc && Object.keys(bhSbc).length > 0) {
                                        normalizedSbcDetails.push({ d: bhSbc, bhIdx, entryIdx: 0 });
                                      }
                                    });

                                    if (normalizedSbcDetails.length === 0) return null;

                                    const resolvedName = materialName || cat;
                                    const soilSbcs = normalizedSbcDetails.filter(
                                      ({ d }) =>
                                        d &&
                                        (resolvedName === 'Soil' ||
                                          d.foundationType === 'Soil' ||
                                          (resolvedName === 'Soil and Rock' &&
                                            d.foundationType !== 'Rock'))
                                    );
                                    const rockSbcs = normalizedSbcDetails.filter(
                                      ({ d }) =>
                                        d &&
                                        (resolvedName === 'Rock' || d.foundationType === 'Rock')
                                    );

                                    const renderSbcTable = (isRock, rows) => {
                                      if (rows.length === 0) return null;
                                      return (
                                        <div className="space-y-3 mt-4">
                                          <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                            <Package className="w-3 h-3 text-purple-500" /> SBC
                                            Details -{' '}
                                            {isRock ? 'Rock Foundation' : 'Soil Foundation'}
                                          </h5>
                                          <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                            <table className="w-full min-w-full text-left text-sm">
                                              <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                                <tr>
                                                  <th className="p-2.5 font-bold text-center w-24 whitespace-nowrap">
                                                    BH
                                                  </th>
                                                  {!isRock && (
                                                    <th className="p-2.5 font-bold whitespace-nowrap">
                                                      Shape
                                                    </th>
                                                  )}
                                                  {!isRock && (
                                                    <th className="p-2.5 font-bold whitespace-nowrap">
                                                      Material
                                                    </th>
                                                  )}
                                                  {isRock && (
                                                    <th className="p-2.5 font-bold whitespace-nowrap">
                                                      Rock Top/Bottom
                                                    </th>
                                                  )}
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    Width B (m)
                                                  </th>
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    Length L (m)
                                                  </th>
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    Depth Df (m)
                                                  </th>
                                                  {!isRock && (
                                                    <th className="p-2.5 font-bold whitespace-nowrap">
                                                      Cohesion C
                                                    </th>
                                                  )}
                                                  {!isRock && (
                                                    <th className="p-2.5 font-bold whitespace-nowrap">
                                                      Angle Φ
                                                    </th>
                                                  )}
                                                  {!isRock && (
                                                    <th className="p-2.5 font-bold whitespace-nowrap">
                                                      Unit Wt γ
                                                    </th>
                                                  )}
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    Safe BC (qs)
                                                  </th>
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    Allowable BC (qa)
                                                  </th>
                                                  {!isRock && (
                                                    <th className="p-2.5 font-bold whitespace-nowrap">
                                                      Safe BP (qsafe)
                                                    </th>
                                                  )}
                                                  <th className="p-2.5 font-bold whitespace-nowrap">
                                                    Rec. SBC
                                                  </th>
                                                </tr>
                                              </thead>
                                              <tbody className="divide-y divide-gray-100 dark:divide-border">
                                                {rows.map(({ d, bhIdx, entryIdx }, idx) => {
                                                  const computed = isRock
                                                    ? computeRockSbcValues(d)
                                                    : computeSoilSbcValues(d, settings);
                                                  const hasMultiple =
                                                    Array.isArray(sbcDetails[bhIdx]) &&
                                                    sbcDetails[bhIdx].length > 1;
                                                  return (
                                                    <tr
                                                      key={`sbc-${bhIdx}-${idx}`}
                                                      className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors"
                                                    >
                                                      <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">
                                                        BH-{bhIdx + 1}
                                                        {hasMultiple ? ` (${entryIdx + 1})` : ''}
                                                      </td>
                                                      {!isRock && (
                                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">
                                                          {d.sbcShape || '-'}
                                                        </td>
                                                      )}
                                                      {!isRock && (
                                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">
                                                          {d.soilTypeInput || '-'}
                                                        </td>
                                                      )}
                                                      {isRock && (
                                                        <td className="p-2.5 font-medium text-gray-800 dark:text-foreground">
                                                          {d.depthTop || d.depthBottom
                                                            ? `${d.depthTop || 0} - ${d.depthBottom || 0}`
                                                            : '-'}
                                                        </td>
                                                      )}
                                                      <td className="p-2.5 font-mono text-gray-700 dark:text-foreground">
                                                        {d.sbcB || d.widthB || '-'}
                                                      </td>
                                                      <td className="p-2.5 font-mono text-gray-700 dark:text-foreground">
                                                        {d.sbcL || d.lengthL || '-'}
                                                      </td>
                                                      <td className="p-2.5 font-mono text-gray-700 dark:text-foreground">
                                                        {d.sbcD || d.df || '-'}
                                                      </td>
                                                      {!isRock && (
                                                        <td className="p-2.5 font-mono text-gray-700 dark:text-foreground">
                                                          {d.sbcC || '-'}
                                                        </td>
                                                      )}
                                                      {!isRock && (
                                                        <td className="p-2.5 font-mono text-gray-700 dark:text-foreground">
                                                          {d.sbcPhi || '-'}
                                                        </td>
                                                      )}
                                                      {!isRock && (
                                                        <td className="p-2.5 font-mono text-gray-700 dark:text-foreground">
                                                          {d.sbcGamma || '-'}
                                                        </td>
                                                      )}
                                                      <td className="p-2.5 font-mono text-gray-700 dark:text-foreground">
                                                        {computed.computedQs !== null &&
                                                        computed.computedQs !== undefined
                                                          ? Number(computed.computedQs).toFixed(2)
                                                          : '-'}
                                                      </td>
                                                      <td className="p-2.5 font-mono text-gray-700 dark:text-foreground">
                                                        {computed.computedQa !== null &&
                                                        computed.computedQa !== undefined
                                                          ? Number(computed.computedQa).toFixed(2)
                                                          : '-'}
                                                      </td>
                                                      {!isRock && (
                                                        <td className="p-2.5 font-mono text-gray-700 dark:text-foreground">
                                                          {computed.computedQsafe !== null &&
                                                          computed.computedQsafe !== undefined
                                                            ? Number(
                                                                computed.computedQsafe
                                                              ).toFixed(2)
                                                            : '-'}
                                                        </td>
                                                      )}
                                                      <td className="p-2.5 text-primary font-bold font-mono">
                                                        {computed.computedRecommendedSbc !== null &&
                                                        computed.computedRecommendedSbc !==
                                                          undefined
                                                          ? Number(
                                                              computed.computedRecommendedSbc
                                                            ).toFixed(2)
                                                          : '-'}
                                                      </td>
                                                    </tr>
                                                  );
                                                })}
                                              </tbody>
                                            </table>
                                          </div>
                                        </div>
                                      );
                                    };

                                    return (
                                      <div className="flex flex-col gap-2 w-full">
                                        {renderSbcTable(false, soilSbcs)}
                                        {renderSbcTable(true, rockSbcs)}
                                      </div>
                                    );
                                  })()}

                                  {/* Sub-Soil Profile Table */}
                                  {geotechData.subSoilProfile?.some((bh) => bh.length > 0) && (
                                    <div className="space-y-3">
                                      <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                        <LandPlot className="w-3 h-3 text-emerald-500" /> Sub-Soil
                                        Profile
                                      </h5>
                                      <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                        <table className="w-full min-w-full text-left text-sm">
                                          <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                            <tr>
                                              <th className="p-2.5 font-bold text-center w-20 whitespace-nowrap">
                                                BH
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Depth (m)
                                              </th>
                                              <th className="p-2.5 font-bold">
                                                Description
                                              </th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-100 dark:divide-border">
                                            {geotechData.subSoilProfile.map((bh, bhIdx) =>
                                              bh.map((d, dIdx) => (
                                                <tr
                                                  key={`profile-${bhIdx}-${dIdx}`}
                                                  className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors"
                                                >
                                                  <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">
                                                    BH-{bhIdx + 1}
                                                  </td>
                                                  <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap">
                                                    {d.depth || '-'}
                                                  </td>
                                                  <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                    {d.description || '-'}
                                                  </td>
                                                </tr>
                                              ))
                                            )}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  )}

                                  {/* Sieve Analysis Table */}
                                  {grainSizeAnalysis.some((bh) => bh.length > 0) && (
                                    <div className="space-y-3">
                                      <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                        <Layers className="w-3 h-3 text-orange-500" /> Sieve
                                        Analysis - Weight Retained (gms)
                                      </h5>
                                      <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                        <table className="w-full min-w-full text-left text-sm">
                                          <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                            <tr>
                                              <th className="p-2.5 font-bold text-center w-20 whitespace-nowrap">
                                                BH
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Depth
                                              </th>
                                              {[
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
                                              ].map(({ key, label }) => (
                                                <th
                                                  key={key}
                                                  className="p-2.5 font-bold text-center whitespace-nowrap"
                                                >
                                                  {label}
                                                </th>
                                              ))}
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-100 dark:divide-border">
                                            {grainSizeAnalysis.map((bh, bhIdx) =>
                                              bh.map((d, dIdx) => (
                                                <tr
                                                  key={`sieve-${bhIdx}-${dIdx}`}
                                                  className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors"
                                                >
                                                  <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">
                                                    BH-{bhIdx + 1}
                                                  </td>
                                                  <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap">
                                                    {d.depth || '-'}
                                                  </td>
                                                  {[
                                                    'sieve0',
                                                    'sieve1',
                                                    'sieve2',
                                                    'sieve3',
                                                    'sieve4',
                                                    'sieve5',
                                                    'sieve6',
                                                    'sieve7',
                                                    'sieve8',
                                                    'sieve9',
                                                    'sieve10',
                                                  ].map((key) => (
                                                    <td
                                                      key={key}
                                                      className="p-2.5 text-center text-gray-600 dark:text-muted-foreground font-mono whitespace-nowrap"
                                                    >
                                                      {d[key] ?? '-'}
                                                    </td>
                                                  ))}
                                                </tr>
                                              ))
                                            )}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  )}
                                  {/* Hydrometer Analysis Table */}
                                  {grainSizeAnalysis.some((bh) => bh.some((d) => d.hydrometerData)) && (
                                    <div className="space-y-3">
                                      <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                        <Layers className="w-3 h-3 text-emerald-500" /> Hydrometer Analysis & Soil Bifurcation (IS 2720: Part 4)
                                      </h5>
                                      <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                        <table className="w-full min-w-full text-left text-sm">
                                          <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground text-xs">
                                            <tr>
                                              <th className="p-2.5 font-bold text-center w-20 whitespace-nowrap">BH</th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">Depth</th>
                                              <th className="p-2.5 font-bold text-center whitespace-nowrap">Gs</th>
                                              <th className="p-2.5 font-bold text-center whitespace-nowrap">75µ Passing</th>
                                              <th className="p-2.5 font-bold text-center whitespace-nowrap">Silt (0.075-0.002mm)</th>
                                              <th className="p-2.5 font-bold text-center whitespace-nowrap">Clay (&lt;0.002mm)</th>
                                              <th className="p-2.5 font-bold text-center whitespace-nowrap">Readings</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-100 dark:divide-border text-xs">
                                            {grainSizeAnalysis.map((bh, bhIdx) =>
                                              bh
                                                .filter((d) => d.hydrometerData)
                                                .map((d, dIdx) => (
                                                  <tr
                                                    key={`hydro-${bhIdx}-${dIdx}`}
                                                    className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors"
                                                  >
                                                    <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">
                                                      BH-{bhIdx + 1}
                                                    </td>
                                                    <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap">
                                                      {d.depth || '-'}
                                                    </td>
                                                    <td className="p-2.5 text-center font-mono text-gray-600 dark:text-muted-foreground whitespace-nowrap">
                                                      {d.hydrometerData?.specificGravitySoil || '2.55'}
                                                    </td>
                                                    <td className="p-2.5 text-center font-mono font-semibold text-primary whitespace-nowrap">
                                                      {d.sieve9 !== '' && d.sieve9 !== undefined ? `${d.sieve9}%` : '-'}
                                                    </td>
                                                    <td className="p-2.5 text-center font-mono font-semibold text-emerald-600 whitespace-nowrap">
                                                      {d.hydrometerData?.bifurcation?.silt !== undefined
                                                        ? `${d.hydrometerData.bifurcation.silt}%`
                                                        : '-'}
                                                    </td>
                                                    <td className="p-2.5 text-center font-mono font-semibold text-teal-600 whitespace-nowrap">
                                                      {d.hydrometerData?.bifurcation?.clay !== undefined
                                                        ? `${d.hydrometerData.bifurcation.clay}%`
                                                        : '-'}
                                                    </td>
                                                    <td className="p-2.5 text-center font-mono text-gray-500 whitespace-nowrap">
                                                      {d.hydrometerData?.readings?.filter((r) => r.hmReading !== '' && r.hmReading !== null)?.length || 0} pts
                                                    </td>
                                                  </tr>
                                                ))
                                            )}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  )}
                                  {/* Chemical Analysis Table */}
                                  {geotechData.chemicalAnalysis?.some(
                                    (d) => d.phValue || d.sulphates
                                  ) && (
                                    <div className="space-y-3">
                                      <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                        <FlaskConical className="w-3 h-3 text-rose-500" /> Chemical
                                        Analysis
                                      </h5>
                                      <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                        <table className="w-full min-w-full text-left text-sm">
                                          <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                            <tr>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                pH Value
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Sulphates
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Chlorides
                                              </th>
                                              <th className="p-2.5 font-bold">
                                                Other Parameters
                                              </th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-100 dark:divide-border">
                                            {geotechData.chemicalAnalysis.map((d, idx) => (
                                              <tr
                                                key={`chem-${idx}`}
                                                className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors"
                                              >
                                                <td className="p-2.5 font-medium text-gray-800 dark:text-foreground whitespace-nowrap">
                                                  {d.phValue || '-'}
                                                </td>
                                                <td className="p-2.5 text-gray-600 dark:text-muted-foreground whitespace-nowrap">
                                                  {d.sulphates || '-'}
                                                </td>
                                                <td className="p-2.5 text-gray-600 dark:text-muted-foreground whitespace-nowrap">
                                                  {d.chlorides || '-'}
                                                </td>
                                                <td className="p-2.5 text-gray-500 dark:text-muted-foreground italic text-xs">
                                                  {d.additionalKeys
                                                    ?.filter((k) => k.key)
                                                    .map((k) => `${k.key}: ${k.value}`)
                                                    .join(', ') || '-'}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  )}

                                  {/* Direct Shear Results Table */}
                                  {geotechData.directShearResults?.some((bh) => bh.length > 0) && (
                                    <div className="space-y-3">
                                      <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                        <Beaker className="w-3 h-3 text-indigo-500" /> Direct Shear
                                        Results
                                      </h5>
                                      <div className="overflow-x-auto border dark:border-border rounded-xl shadow-sm bg-white dark:bg-card overflow-hidden w-full">
                                        <table className="w-full min-w-full text-left text-sm">
                                          <thead className="bg-gray-50 dark:bg-muted/40 border-b dark:border-border text-gray-600 dark:text-muted-foreground">
                                            <tr>
                                              <th className="p-2.5 font-bold text-center w-20 whitespace-nowrap">
                                                BH
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Type
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Depth
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                Shear Box Size
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                c Value
                                              </th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">
                                                φ Value
                                              </th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-100 dark:divide-border">
                                            {geotechData.directShearResults.map((bh, bhIdx) =>
                                              bh.map((d, dIdx) => (
                                                <tr
                                                  key={`shear-${bhIdx}-${dIdx}`}
                                                  className="hover:bg-gray-50/50 dark:hover:bg-muted/30 transition-colors"
                                                >
                                                  <td className="p-2.5 text-center font-bold text-gray-400 dark:text-muted-foreground whitespace-nowrap">
                                                    BH-{bhIdx + 1}
                                                  </td>
                                                  <td className="p-2.5 whitespace-nowrap">
                                                    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                                      d.sampleType === 'UDS'
                                                        ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                                                    }`}>
                                                      {d.sampleType === 'UDS' ? 'UDS' : 'DS'}
                                                    </span>
                                                  </td>
                                                  <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                    {d.depthOfSample ? `${d.depthOfSample} m` : '-'}
                                                  </td>
                                                  <td className="p-2.5 text-gray-600 dark:text-muted-foreground">
                                                    {d.shearBoxSize || '-'}
                                                  </td>
                                                  <td className="p-2.5 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                                    {d.cValue ? `${d.cValue} kg/cm²` : '-'}
                                                    {d.cValueKPa && (
                                                      <span className="text-[10px] text-gray-400 font-normal ml-1">
                                                        ({d.cValueKPa} kN/m²)
                                                      </span>
                                                    )}
                                                  </td>
                                                  <td className="p-2.5 font-mono font-bold text-indigo-700 dark:text-indigo-400">
                                                    {d.phiValue ? `${d.phiValue}°` : '-'}
                                                  </td>
                                                </tr>
                                              ))
                                            )}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                            <p className="text-[10px] text-gray-400 italic mt-4 flex items-center gap-2">
                              <div className="w-1 h-1 rounded-full bg-gray-300" />
                              Click Edit Results to manage complex geotechnical tables.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Manual Geotech Data Card */}
                  {testResults[cat]?.['ManualData'] &&
                    Object.keys(testResults[cat]?.['ManualData']).length > 0 && (
                      <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full md:col-span-1 lg:col-span-1 hidden">
                        <div>
                          <h4 className="text-sm font-bold text-gray-800 mb-2 flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-blue-500" />
                            Manual Investigation Data
                          </h4>
                          <div className="space-y-2 mt-4 bg-gray-50/50 p-3 rounded-lg border">
                            {Object.entries(testResults[cat]?.['ManualData']).map(([key, val]) => {
                              if (!val) return null;
                              const field = MANUAL_GEOTECH_FIELDS.find((f) => f.key === key);
                              return (
                                <div
                                  key={key}
                                  className="flex justify-between items-start text-xs border-b border-gray-100 last:border-0 pb-1 last:pb-0"
                                >
                                  <span className="text-gray-500 font-medium">
                                    {field?.label || key}:
                                  </span>
                                  <span className="text-gray-900 font-bold text-right ml-2">
                                    {val}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  {testTypes.map((testName) => {
                    const testEntry = testResults[cat]?.[testName] || {};
                    const testValues = testEntry.values || {};
                    const testPoints = testEntry.points || [];
                    const remarks = testEntry.remarks || '';
                    const hasData =
                      Object.keys(testValues).length > 0 ||
                      testPoints.length > 0 ||
                      Boolean(remarks);

                    if (isFieldTest) {
                      const isFieldCbrTest =
                        cat === 'Field CBR (California Bearing Ratio) Test' ||
                        testName === 'Field CBR (California Bearing Ratio) Test';
                      const cbrData =
                        testEntry.fieldCbr || testValues['fieldCbr'] || testResults[cat]?.fieldCbr;
                      const def = FIELD_TEST_DEFAULTS[testName] || FIELD_TEST_DEFAULTS[cat] || {};
                      const resultVal =
                        (isFieldCbrTest && cbrData?.reportedCbr)
                          ? cbrData.reportedCbr
                          : (testValues['Observed Result'] || testValues['Result']);
                      const unitVal = testValues['Unit'] || def.unit || '';
                      const standardVal = testValues['Test Standard'] || def.standard || '';
                      const dateVal =
                        (isFieldCbrTest && cbrData?.metadata?.testStartDate)
                          ? cbrData.metadata.testStartDate
                          : (testValues['Test Date'] || '');
                      const locVal =
                        (isFieldCbrTest && cbrData?.metadata?.depth)
                          ? cbrData.metadata.depth
                          : (testValues['Location / Chainage'] || '');
                      const depthVal =
                        (isFieldCbrTest && cbrData?.cbr25)
                          ? `2.5mm: ${cbrData.cbr25}% | 5.0mm: ${cbrData.cbr50 || '-'}%`
                          : (testValues['Depth / Level'] || '');

                      return (
                        <div
                          key={testName}
                          className="bg-white dark:bg-card p-6 rounded-none border border-gray-100 dark:border-border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full w-full col-span-full md:col-span-2 lg:col-span-3"
                        >
                          <div>
                            {/* Single Top Header - Matching Soil tab structure and spacing */}
                            <div className="flex items-center justify-between mb-4">
                              <div className="flex items-center gap-2">
                                <Compass className="w-4 h-4 text-primary" />
                                <h4 className="text-sm font-bold text-gray-800 dark:text-foreground flex items-center gap-2">
                                  {testName}
                                </h4>
                                {standardVal && (
                                  <Badge
                                    variant="secondary"
                                    className="text-[11px] font-mono bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-normal"
                                  >
                                    {standardVal}
                                  </Badge>
                                )}
                              </div>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      if (
                                        cat === 'Field CBR (California Bearing Ratio) Test' ||
                                        testName === 'Field CBR (California Bearing Ratio) Test'
                                      ) {
                                        setFieldCbrModalCategory(cat);
                                      } else {
                                        setSelectedCategory(cat);
                                      }
                                    }}
                                    className="h-8 text-xs font-semibold"
                                  >
                                    <Edit className="w-3 h-3 mr-1" />
                                    Edit {materialName || cat} Test Data
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent className="bg-gray-900 text-white border-gray-800">
                                  <p className="text-xs">
                                    Open data entry form for {materialName || cat}
                                  </p>
                                </TooltipContent>
                              </Tooltip>
                            </div>

                            {!hasData ? (
                              <p className="text-xs text-gray-500 dark:text-gray-400 mb-4 mt-2">
                                Pending field test input
                              </p>
                            ) : (
                              <div className="space-y-6 mt-4">
                                {/* Highlights Grid */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-3">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                                      {def.resultLabel || 'Observed Result'}
                                    </span>
                                    <p className="text-lg font-extrabold text-primary mt-0.5">
                                      {resultVal || '-'}{' '}
                                      <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">
                                        {unitVal}
                                      </span>
                                    </p>
                                  </div>
                                  <div className="bg-gray-50 dark:bg-gray-850 border border-gray-100 dark:border-gray-800 rounded-xl p-3">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                      Test Date
                                    </span>
                                    <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5">
                                      {dateVal || '-'}
                                    </p>
                                  </div>
                                  <div className="bg-gray-50 dark:bg-gray-850 border border-gray-100 dark:border-gray-800 rounded-xl p-3">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                      Location / Chainage
                                    </span>
                                    <p
                                      className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5 truncate"
                                      title={locVal}
                                    >
                                      {locVal || '-'}
                                    </p>
                                  </div>
                                  <div className="bg-gray-50 dark:bg-gray-850 border border-gray-100 dark:border-gray-800 rounded-xl p-3">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                      Depth / Level
                                    </span>
                                    <p
                                      className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5 truncate"
                                      title={depthVal}
                                    >
                                      {depthVal || '-'}
                                    </p>
                                  </div>
                                </div>

                                {/* Multi-point Readings Table */}
                                {testPoints && testPoints.length > 0 && (
                                  <div className="border border-gray-100 dark:border-gray-800 rounded-xl overflow-hidden">
                                    <div className="bg-gray-50 dark:bg-gray-800/60 px-3 py-2 border-b border-gray-100 dark:border-gray-800 text-xs font-bold text-gray-600 dark:text-gray-300 flex items-center justify-between">
                                      <span>Recorded Points / Chainages ({testPoints.length})</span>
                                    </div>
                                    <table className="w-full text-left text-xs">
                                      <thead className="bg-gray-50/50 dark:bg-gray-800/30 border-b border-gray-100 dark:border-gray-800 text-gray-500">
                                        <tr>
                                          <th className="p-2 font-semibold">#</th>
                                          <th className="p-2 font-semibold">Point / Chainage</th>
                                          <th className="p-2 font-semibold">Depth (m)</th>
                                          <th className="p-2 font-semibold">Observed Value</th>
                                          <th className="p-2 font-semibold">Remarks</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                        {testPoints.map((pt, pIdx) => (
                                          <tr
                                            key={pIdx}
                                            className="hover:bg-gray-50/50 dark:hover:bg-gray-800/40"
                                          >
                                            <td className="p-2 text-gray-400 font-mono">{pIdx + 1}</td>
                                            <td className="p-2 font-medium text-gray-900 dark:text-gray-100">
                                              {pt.point || '-'}
                                            </td>
                                            <td className="p-2 text-gray-600 dark:text-gray-400">
                                              {pt.depth ? `${pt.depth} m` : '-'}
                                            </td>
                                            <td className="p-2 font-bold text-primary font-mono">
                                              {pt.value || '-'} {pt.unit || unitVal}
                                            </td>
                                            <td className="p-2 text-gray-500 dark:text-gray-400">
                                              {pt.remarks || '-'}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}

                                {/* Remarks & Observations */}
                                {remarks && (
                                  <div className="p-3 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40 rounded-xl text-xs text-amber-900 dark:text-amber-300">
                                    <span className="font-bold uppercase tracking-wider text-[10px] text-amber-700 dark:text-amber-400 block mb-0.5">
                                      Site Observations & Remarks:
                                    </span>
                                    <p className="whitespace-pre-line">{remarks}</p>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={testName}
                        className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-full"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                              <div
                                className={`w-2 h-2 rounded-full ${hasData ? 'bg-green-500' : 'bg-amber-400'}`}
                              />
                              {testName}
                            </h4>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedCategory(cat)}
                              className="h-7 text-xs"
                            >
                              <Edit className="w-3 h-3 mr-1" /> Edit
                            </Button>
                          </div>
                          {!hasData ? (
                            <p className="text-xs text-gray-500 mb-4">Pending input</p>
                          ) : (
                            <div className="mb-6 space-y-2 max-h-40 overflow-y-auto no-scrollbar border p-3 rounded-lg bg-gray-50/50">
                              {Object.entries(testValues).map(([k, v]) => (
                                <div
                                  key={k}
                                  className="flex justify-between items-center text-xs border-b border-gray-100 last:border-0 pb-1 last:pb-0"
                                >
                                  <span
                                    className="text-gray-500 max-w-[55%] truncate pr-2"
                                    title={k}
                                  >
                                    {k}
                                  </span>
                                  <span
                                    className="font-medium text-gray-900 truncate text-right"
                                    title={String(v)}
                                  >
                                    {String(v) || '-'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </TabsContent>
            );
          })}
        </Tabs>
      ) : (
        <div className="bg-white border border-gray-100 p-8 rounded-xl text-center shadow-sm">
          <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-primary/10 flex items-center justify-center">
            <AlertCircle className="w-8 h-8 text-primary" />
          </div>
          <h3 className="text-lg font-bold text-gray-900">No Authorized Test Streams</h3>
          <p className="text-gray-500 mt-2">
            You don't have the assigned capability to perform tests for this job's categories.
          </p>
        </div>
      )}

      {/* Category Test Data Input Dialog */}
      <Dialog open={!!selectedCategory} onOpenChange={(open) => !open && setSelectedCategory(null)}>
        <DialogContent className="w-[96vw] max-w-[1800px] max-h-[96vh] overflow-hidden flex flex-col p-0 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-800">
          <DialogHeader className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50">
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-gray-800">
              <FlaskConical className="w-5 h-5 text-primary" />
              {materials.find((m) => String(m.id) === String(selectedCategory))?.name ||
                selectedCategory}{' '}
              Test Data Entry
            </DialogTitle>
          </DialogHeader>
          {selectedCategory && (
            <div className="flex flex-col h-full overflow-hidden">
              <div className="flex-1 overflow-y-auto p-2 space-y-6 custom-scrollbar">
                {selectedCategory && (
                  <div className="space-y-4">
                    {/* Entry Mode Selection - Only for Geotech categories */}
                    {getMaterialAndForms(selectedCategory).isGeotech && (
                      <div className="flex flex-wrap items-center gap-4 p-2 bg-gray-50 rounded-xl border border-gray-100">
                        <Label className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                          Entry Mode
                        </Label>

                        <Select value={entryMode} onValueChange={setEntryMode}>
                          <SelectTrigger className="h-8 w-[180px] bg-white border-gray-200 text-xs px-2">
                            <SelectValue placeholder="Select mode" />
                          </SelectTrigger>

                          <SelectContent>
                            <SelectItem className="text-xs py-1 min-h-0" value="Manual Augering">
                              Manual Augering
                            </SelectItem>

                            <SelectItem className="text-xs py-1 min-h-0" value="Rotary Drilling">
                              Rotary Drilling
                            </SelectItem>
                          </SelectContent>
                        </Select>

                        {entryMode === 'Manual Augering' && (
                          <>
                            <Label className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                              R.L. Values
                            </Label>
                            <Select value={rlValuesNote} onValueChange={setRlValuesNote}>
                              <SelectTrigger className="h-8 w-[360px] bg-white border-gray-200 text-xs px-2">
                                <SelectValue placeholder="Select R.L. note" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem
                                  className="text-xs py-1 min-h-0"
                                  value="R.L. Values are assumed."
                                >
                                  R.L. Values are assumed.
                                </SelectItem>
                                <SelectItem
                                  className="text-xs py-1 min-h-0"
                                  value="R.L. Values are provided as furnished by the client."
                                >
                                  R.L. Values are provided as furnished by the client.
                                </SelectItem>
                              </SelectContent>
                            </Select>
                            {rlValuesNote ===
                              'R.L. Values are provided as furnished by the client.' && (
                              <span className="text-[11px] text-primary font-medium">
                                Enter Borehole R.L. (m) in each borehole below
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* Drilling Form (Geotech Only) */}
                    {getMaterialAndForms(selectedCategory).isGeotech && (
                      <div className="space-y-4 rounded-xl border border-gray-100 p-4 bg-white shadow-sm mb-4">
                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2 mb-2">
                          Geotechnical Inputs
                        </h3>
                        <GeotechTestForm
                          materialCategory={
                            materials.find((m) => String(m.id) === String(selectedCategory))
                              ?.name || selectedCategory
                          }
                          projectAddress={jobDetails?.project_address || ''}
                          rlValuesNote={entryMode === 'Manual Augering' ? rlValuesNote : ''}
                          value={testResults[selectedCategory]?.['GeotechData'] || {}}
                          enabledForms={getMaterialAndForms(selectedCategory).forms}
                          onChange={(val) => {
                            console.log('[GeotechTestForm onChange] maxDepths:', val?.maxDepths);
                            setTestResults((prev) => ({
                              ...prev,
                              [selectedCategory]: {
                                ...(prev[selectedCategory] || {}),
                                GeotechData: val,
                              },
                            }));
                          }}
                        />
                      </div>
                    )}

                    {/* Regular Tests (non-geotech categories only) */}
                    {getMaterialAndForms(selectedCategory).isRegular && (
                      inwardFieldTests.includes(selectedCategory) ||
                      FIELD_TESTS_NO_SAMPLES.includes(selectedCategory) ||
                      Boolean(FIELD_TEST_DEFAULTS[selectedCategory])
                    ) ? (
                      (() => {
                        const testName = selectedCategory;
                        const def = FIELD_TEST_DEFAULTS[selectedCategory] || {};
                        const currentData = testResults[selectedCategory]?.[testName] || {};
                        const currentValues = currentData.values || {};
                        const currentPoints = currentData.points || [];
                        const currentRemarks = currentData.remarks || '';

                        const testDate = currentValues['Test Date'] || '';
                        const locationRef = currentValues['Location / Chainage'] || '';
                        const depthLevel = currentValues['Depth / Level'] || '';
                        const standardCode = currentValues['Test Standard'] ?? (def.standard || '');
                        const observedResult = currentValues['Observed Result'] || currentValues['Result'] || '';
                        const unitVal = currentValues['Unit'] ?? (def.unit || '');

                        const updateFieldValue = (key, val) => {
                          setTestResults((prev) => {
                            const catData = prev[selectedCategory] || {};
                            const tData = catData[testName] || {};
                            const vals = { ...(tData.values || {}) };
                            vals[key] = val;
                            return {
                              ...prev,
                              [selectedCategory]: {
                                ...catData,
                                [testName]: {
                                  ...tData,
                                  values: vals,
                                },
                              },
                            };
                          });
                        };

                        const updateRemarks = (remarksVal) => {
                          setTestResults((prev) => {
                            const catData = prev[selectedCategory] || {};
                            const tData = catData[testName] || {};
                            return {
                              ...prev,
                              [selectedCategory]: {
                                ...catData,
                                [testName]: {
                                  ...tData,
                                  remarks: remarksVal,
                                },
                              },
                            };
                          });
                        };

                        const handleAddPoint = () => {
                          setTestResults((prev) => {
                            const catData = prev[selectedCategory] || {};
                            const tData = catData[testName] || {};
                            const points = [...(tData.points || [])];
                            points.push({
                              point: `Point ${points.length + 1}`,
                              depth: '',
                              value: '',
                              unit: unitVal,
                              remarks: '',
                            });
                            return {
                              ...prev,
                              [selectedCategory]: {
                                ...catData,
                                [testName]: {
                                  ...tData,
                                  points,
                                },
                              },
                            };
                          });
                        };

                        const handleUpdatePoint = (index, field, val) => {
                          setTestResults((prev) => {
                            const catData = prev[selectedCategory] || {};
                            const tData = catData[testName] || {};
                            const points = [...(tData.points || [])];
                            if (points[index]) {
                              points[index] = { ...points[index], [field]: val };
                            }
                            return {
                              ...prev,
                              [selectedCategory]: {
                                ...catData,
                                [testName]: {
                                  ...tData,
                                  points,
                                },
                              },
                            };
                          });
                        };

                        const handleRemovePoint = (index) => {
                          setTestResults((prev) => {
                            const catData = prev[selectedCategory] || {};
                            const tData = catData[testName] || {};
                            const points = (tData.points || []).filter((_, i) => i !== index);
                            return {
                              ...prev,
                              [selectedCategory]: {
                                ...catData,
                                [testName]: {
                                  ...tData,
                                  points,
                                },
                              },
                            };
                          });
                        };

                        return (
                          <div className="space-y-6">
                            {/* Field CBR Curve Banner */}
                            {selectedCategory === 'Field CBR (California Bearing Ratio) Test' && (
                              <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50/60 dark:from-emerald-950/30 dark:via-teal-950/20 dark:to-emerald-950/30 p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                                      <Calculator className="w-4 h-4" />
                                    </div>
                                    <span className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                                      Load vs Penetration Curve & CBR Calculator
                                    </span>
                                    {currentData.fieldCbr?.reportedCbr && (
                                      <Badge className="bg-emerald-600 text-white text-[11px] font-semibold">
                                        Calculated: {currentData.fieldCbr.reportedCbr}% ({currentData.fieldCbr.condition || 'Soaked'})
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="text-xs text-gray-600 dark:text-gray-300">
                                    {currentData.fieldCbr?.reportedCbr
                                      ? `2.5mm CBR: ${currentData.fieldCbr.cbr25 || '-'}% • 5.0mm CBR: ${currentData.fieldCbr.cbr50 || '-'}%${currentData.fieldCbr.isCorrectionApplied ? ` • Zero Offset: ${currentData.fieldCbr.zeroOffset}mm` : ''}`
                                      : 'Enter dial gauge readings to automatically construct the load-penetration curve and calculate CBR %.'}
                                  </p>
                                </div>
                                <Button
                                  type="button"
                                  onClick={() => setFieldCbrModalCategory(selectedCategory)}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-9 font-semibold shadow-sm flex items-center gap-1.5"
                                >
                                  <Calculator className="w-3.5 h-3.5" />
                                  {currentData.fieldCbr?.reportedCbr ? 'Edit CBR Curve & Observations' : 'Open Field CBR Calculator'}
                                </Button>
                              </div>
                            )}

                            {/* Field Test Header Summary */}
                            <div className="bg-gradient-to-r from-blue-50 to-indigo-50/50 dark:from-blue-950/20 dark:to-indigo-950/20 p-4 rounded-xl border border-blue-100 dark:border-blue-900/40">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <Compass className="w-5 h-5 text-primary" />
                                    <h3 className="text-base font-bold text-gray-900 dark:text-white">
                                      {selectedCategory}
                                    </h3>
                                    <Badge variant="outline" className="text-[10px] bg-white text-blue-700 border-blue-200 font-semibold uppercase">
                                      In-Situ Field Test
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">
                                    {def.description || 'Record in-situ field test observations, readings, and site conditions.'}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Badge className="bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 text-xs">
                                    Standard: {standardCode || 'Project Specifications'}
                                  </Badge>
                                </div>
                              </div>
                            </div>

                            {/* Core Field Test Parameters */}
                            <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm space-y-4">
                              <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 text-primary" /> Primary Test Parameters
                              </h4>
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                                <div>
                                  <Label className="text-xs font-semibold text-gray-700">Test Date</Label>
                                  <div className="mt-1">
                                    <AppDatePicker
                                      value={testDate}
                                      onChange={(d) => updateFieldValue('Test Date', d)}
                                      placeholder="Select test date"
                                      className="w-full h-9 text-xs"
                                    />
                                  </div>
                                </div>
                                <div>
                                  <Label className="text-xs font-semibold text-gray-700">Location / Chainage / Reference</Label>
                                  <Input
                                    value={locationRef}
                                    onChange={(e) => updateFieldValue('Location / Chainage', e.target.value)}
                                    placeholder="e.g. Km 14+350 LHS / Point P-1"
                                    className="mt-1 h-9 text-xs"
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs font-semibold text-gray-700">Depth / Reduced Level</Label>
                                  <Input
                                    value={depthLevel}
                                    onChange={(e) => updateFieldValue('Depth / Level', e.target.value)}
                                    placeholder="e.g. 0.50 m below subgrade / GL"
                                    className="mt-1 h-9 text-xs"
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs font-semibold text-gray-700">Test Standard / Code</Label>
                                  <Input
                                    value={standardCode}
                                    onChange={(e) => updateFieldValue('Test Standard', e.target.value)}
                                    placeholder="e.g. IS 2720 / ASTM D6951"
                                    className="mt-1 h-9 text-xs"
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs font-semibold text-gray-700">
                                    {def.resultLabel ? `${def.resultLabel} (Observed Result)` : 'Observed Result / Value'}
                                  </Label>
                                  <div className="relative flex items-center">
                                    <Input
                                      value={observedResult}
                                      onChange={(e) => {
                                        updateFieldValue('Observed Result', e.target.value);
                                        updateFieldValue('Result', e.target.value);
                                      }}
                                      placeholder="e.g. 8.5 / 15 / 240"
                                      className={`mt-1 h-9 text-xs font-bold text-primary ${
                                        selectedCategory === 'Field CBR (California Bearing Ratio) Test' ? 'pr-8' : ''
                                      }`}
                                    />
                                    {selectedCategory === 'Field CBR (California Bearing Ratio) Test' && (
                                      <button
                                        type="button"
                                        onClick={() => setFieldCbrModalCategory(selectedCategory)}
                                        className="absolute right-1 text-emerald-600 hover:text-emerald-700 p-1.5 rounded transition-colors"
                                        title="Open Field CBR Curve Calculator"
                                      >
                                        <Calculator className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <div>
                                  <Label className="text-xs font-semibold text-gray-700">Unit of Measurement</Label>
                                  <Input
                                    value={unitVal}
                                    onChange={(e) => updateFieldValue('Unit', e.target.value)}
                                    placeholder="e.g. %, mm/blow, kN/m², Ω·m, Tonnes"
                                    className="mt-1 h-9 text-xs"
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Additional Test Points / Locations (Multi-run) */}
                            <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm space-y-4">
                              <div className="flex items-center justify-between">
                                <div>
                                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                                    <MapPin className="w-3.5 h-3.5 text-primary" /> Test Points & Chainage Readings (Optional)
                                  </h4>
                                  <p className="text-[11px] text-gray-400">
                                    Add individual points, trial pits, or chainage measurements if multiple tests were conducted.
                                  </p>
                                </div>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={handleAddPoint}
                                  className="h-8 text-xs font-bold border-primary/30 text-primary hover:bg-primary/5"
                                >
                                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Test Point
                                </Button>
                              </div>

                              {currentPoints.length > 0 && (
                                <div className="border border-gray-100 rounded-xl overflow-hidden">
                                  <table className="w-full text-left text-xs">
                                    <thead className="bg-gray-50 border-b border-gray-100 text-gray-600 font-semibold">
                                      <tr>
                                        <th className="p-2.5 w-12 text-center">#</th>
                                        <th className="p-2.5">Point / Chainage</th>
                                        <th className="p-2.5 w-32">Depth (m)</th>
                                        <th className="p-2.5 w-36">Reading / Value</th>
                                        <th className="p-2.5 w-28">Unit</th>
                                        <th className="p-2.5">Observations / Notes</th>
                                        <th className="p-2.5 w-14 text-center">Action</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                      {currentPoints.map((pt, pIdx) => (
                                        <tr key={pIdx} className="hover:bg-gray-50/50">
                                          <td className="p-2.5 text-center text-gray-400 font-mono font-bold">
                                            {pIdx + 1}
                                          </td>
                                          <td className="p-2.5">
                                            <Input
                                              value={pt.point || ''}
                                              onChange={(e) => handleUpdatePoint(pIdx, 'point', e.target.value)}
                                              placeholder="e.g. Point 1 / Ch 12+100"
                                              className="h-8 text-xs"
                                            />
                                          </td>
                                          <td className="p-2.5">
                                            <Input
                                              value={pt.depth || ''}
                                              onChange={(e) => handleUpdatePoint(pIdx, 'depth', e.target.value)}
                                              placeholder="e.g. 0.50"
                                              className="h-8 text-xs"
                                            />
                                          </td>
                                          <td className="p-2.5">
                                            <Input
                                              value={pt.value || ''}
                                              onChange={(e) => handleUpdatePoint(pIdx, 'value', e.target.value)}
                                              placeholder="e.g. 8.2"
                                              className="h-8 text-xs font-bold text-primary"
                                            />
                                          </td>
                                          <td className="p-2.5">
                                            <Input
                                              value={pt.unit || unitVal}
                                              onChange={(e) => handleUpdatePoint(pIdx, 'unit', e.target.value)}
                                              placeholder={unitVal || 'Unit'}
                                              className="h-8 text-xs"
                                            />
                                          </td>
                                          <td className="p-2.5">
                                            <Input
                                              value={pt.remarks || ''}
                                              onChange={(e) => handleUpdatePoint(pIdx, 'remarks', e.target.value)}
                                              placeholder="Point observation"
                                              className="h-8 text-xs"
                                            />
                                          </td>
                                          <td className="p-2.5 text-center">
                                            <Button
                                              type="button"
                                              variant="ghost"
                                              size="icon"
                                              onClick={() => handleRemovePoint(pIdx)}
                                              className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                                            >
                                              <Trash2 className="w-4 h-4" />
                                            </Button>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>

                            {/* Remarks & Site Conditions */}
                            <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm space-y-2">
                              <Label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                                <ClipboardList className="w-3.5 h-3.5 text-primary" /> Remarks & Site Observations
                              </Label>
                              <Textarea
                                value={currentRemarks}
                                onChange={(e) => updateRemarks(e.target.value)}
                                placeholder="Enter site conditions, strata type, ground moisture, weather conditions, equipment used, calibration notes, or overall conclusions..."
                                rows={4}
                                className="text-xs leading-relaxed"
                              />
                            </div>
                          </div>
                        );
                      })()
                    ) : getMaterialAndForms(selectedCategory).isRegular && (
                      <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {(() => {
                            const materialName = materials.find(
                              (m) => String(m.id) === String(selectedCategory)
                            )?.name;
                            const assignedTestTypes =
                              (jobDetails.test_types || {})[selectedCategory] ||
                              (materialName ? (jobDetails.test_types || {})[materialName] : []) ||
                              [];
                            const dataTestTypes = Object.keys(
                              testResults[selectedCategory] || {}
                            ).filter((k) => k !== 'GeotechData' && k !== 'ManualData' && k !== 'status' && k !== 'remarks');
                            const testTypes = [
                              ...new Set([...assignedTestTypes, ...dataTestTypes]),
                            ];

                            const visibleTestTypes = canAccessAllTestTypes
                              ? testTypes
                              : testTypes.filter((testName) => {
                                  const testDef = labTests.find((t) => t.testType === testName);
                                  if (!testDef || !testDef.group) return true;
                                  return user?.departments?.includes(testDef.group);
                                });

                            if (visibleTestTypes.length === 0) {
                              return (
                                <div className="col-span-full p-8 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200">
                                  <p className="text-gray-500 text-sm">
                                    No regular tests assigned to your department for this category.
                                  </p>
                                </div>
                              );
                            }

                            return visibleTestTypes.map((testName) => (
                              <div
                                key={testName}
                                className="p-4 rounded-xl border border-gray-100 bg-white shadow-sm space-y-4"
                              >
                                <div className="flex items-center justify-between border-b pb-2 mb-2">
                                  <h4 className="text-sm font-bold text-gray-800">{testName}</h4>
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] uppercase font-bold"
                                  >
                                    Regular Test
                                  </Badge>
                                </div>
                                <div className="space-y-3">
                                  <div className="grid gap-2">
                                    <Label className="text-[10px] font-bold text-gray-400 uppercase">
                                      Test Value / Result
                                    </Label>
                                    <Input
                                      value={
                                        testResults[selectedCategory]?.[testName]?.values?.[
                                          'Result'
                                        ] || ''
                                      }
                                      onChange={(e) =>
                                        setTestResults((prev) => ({
                                          ...prev,
                                          [selectedCategory]: {
                                            ...(prev[selectedCategory] || {}),
                                            [testName]: {
                                              ...(prev[selectedCategory]?.[testName] || {}),
                                              values: {
                                                ...(prev[selectedCategory]?.[testName]?.values ||
                                                  {}),
                                                Result: e.target.value,
                                              },
                                            },
                                          },
                                        }))
                                      }
                                      placeholder="Enter numerical or descriptive result"
                                      className="h-9"
                                    />
                                  </div>
                                  <div className="grid gap-2">
                                    <Label className="text-[10px] font-bold text-gray-400 uppercase">
                                      Remarks
                                    </Label>
                                    <Input
                                      value={
                                        testResults[selectedCategory]?.[testName]?.remarks || ''
                                      }
                                      onChange={(e) =>
                                        setTestResults((prev) => ({
                                          ...prev,
                                          [selectedCategory]: {
                                            ...(prev[selectedCategory] || {}),
                                            [testName]: {
                                              ...(prev[selectedCategory]?.[testName] || {}),
                                              remarks: e.target.value,
                                            },
                                          },
                                        }))
                                      }
                                      placeholder="Optional remarks"
                                      className="h-9 text-xs"
                                    />
                                  </div>
                                </div>
                              </div>
                            ));
                          })()}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="sticky bottom-0 z-10 flex justify-end gap-3 px-6 py-4 border-t border-border bg-background/95 backdrop-blur-sm shadow-[0_-4px_12px_rgba(0,0,0,0.08)]">
                <Button
                  variant="ghost"
                  className="px-6 rounded-xl hover:bg-muted font-medium text-muted-foreground"
                  onClick={() => setSelectedCategory(null)}
                  disabled={isSaving}
                >
                  Cancel
                </Button>
                <Button
                  className="px-8 rounded-xl bg-primary hover:bg-primary-dark shadow-lg shadow-primary/20 transition-all active:scale-95 font-bold dark:text-white"
                  onClick={async () => {
                    const ok = await handleSaveResults(selectedCategory);
                    if (ok !== false) setSelectedCategory(null);
                  }}
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <Loader2 className="animate-spin w-4 h-4 mr-2" />
                  ) : (
                    <Save className="w-4 h-4 mr-2" />
                  )}{' '}
                  Save All Results
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Concrete Cube Test Input Modal */}
      {cubeModalCategory && (
        <ConcreteCubeModal
          isOpen={!!cubeModalCategory}
          onClose={() => setCubeModalCategory(null)}
          jobCode={jobDetails?.job_code}
          sampleCode={
            samples.find(
              (s) =>
                String(s.material_type) === String(cubeModalCategory) ||
                materials.find((m) => String(m.id) === String(s.material_type))?.name ===
                  cubeModalCategory
            )?.sample_code || ''
          }
          initialData={testResults[cubeModalCategory]?.CubeData || {}}
          onApply={async (cubeData) => {
            const categoryToSave = cubeModalCategory;
            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...(testResults[categoryToSave] || {}),
                CubeData: cubeData,
              },
            };
            setTestResults(updatedResults);
            setCubeModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
          }}
        />
      )}

      {/* ACT Cube Test Input Modal */}
      {actCubeModalCategory && (
        <ActCubeModal
          isOpen={!!actCubeModalCategory}
          onClose={() => setActCubeModalCategory(null)}
          jobCode={jobDetails?.job_code}
          sampleCode={
            samples.find(
              (s) =>
                String(s.material_type) === String(actCubeModalCategory) ||
                materials.find((m) => String(m.id) === String(s.material_type))?.name ===
                  actCubeModalCategory
            )?.sample_code || ''
          }
          initialData={testResults[actCubeModalCategory]?.ActCubeData || {}}
          onApply={async (actCubeData) => {
            const categoryToSave = actCubeModalCategory;
            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...(testResults[categoryToSave] || {}),
                ActCubeData: actCubeData,
              },
            };
            setTestResults(updatedResults);
            setActCubeModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
          }}
        />
      )}

      {/* Concrete Core Test Input Modal */}
      {concreteCoreModalCategory && (
        <ConcreteCoreModal
          isOpen={!!concreteCoreModalCategory}
          onClose={() => setConcreteCoreModalCategory(null)}
          jobCode={jobDetails?.job_code}
          sampleCode={
            samples.find(
              (s) =>
                String(s.material_type) === String(concreteCoreModalCategory) ||
                materials.find((m) => String(m.id) === String(s.material_type))?.name ===
                  concreteCoreModalCategory
            )?.sample_code || ''
          }
          initialData={testResults[concreteCoreModalCategory]?.ConcreteCoreData || {}}
          onApply={async (concreteCoreData) => {
            const categoryToSave = concreteCoreModalCategory;
            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...(testResults[categoryToSave] || {}),
                ConcreteCoreData: concreteCoreData,
              },
            };
            setTestResults(updatedResults);
            setConcreteCoreModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
          }}
        />
      )}

      {/* Brick Test Input Modal */}
      {brickModalCategory && (
        <BrickTestModal
          isOpen={!!brickModalCategory}
          onClose={() => setBrickModalCategory(null)}
          jobCode={jobDetails?.job_code}
          sampleCode={
            samples.find(
              (s) =>
                String(s.material_type) === String(brickModalCategory) ||
                materials.find((m) => String(m.id) === String(s.material_type))?.name ===
                  brickModalCategory
            )?.sample_code || ''
          }
          initialData={testResults[brickModalCategory]?.BrickData || {}}
          onApply={async (brickData) => {
            const categoryToSave = brickModalCategory;
            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...(testResults[categoryToSave] || {}),
                BrickData: brickData,
              },
            };
            setTestResults(updatedResults);
            setBrickModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
          }}
        />
      )}

      {/* Steel Test Input Modal */}
      {steelModalCategory && (
        <SteelTestModal
          isOpen={!!steelModalCategory}
          onClose={() => setSteelModalCategory(null)}
          jobCode={jobDetails?.job_code}
          sampleCode={
            samples.find(
              (s) =>
                String(s.material_type) === String(steelModalCategory) ||
                materials.find((m) => String(m.id) === String(s.material_type))?.name ===
                  steelModalCategory
            )?.sample_code || ''
          }
          initialData={testResults[steelModalCategory]?.SteelData || {}}
          onApply={async (steelData) => {
            const categoryToSave = steelModalCategory;
            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...(testResults[categoryToSave] || {}),
                SteelData: steelData,
              },
            };
            setTestResults(updatedResults);
            setSteelModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
          }}
        />
      )}

      {/* Structural Steel Test Input Modal */}
      {structuralSteelModalCategory && (
        <StructuralSteelTestModal
          isOpen={!!structuralSteelModalCategory}
          onClose={() => setStructuralSteelModalCategory(null)}
          jobCode={jobDetails?.job_code}
          sampleCode={
            samples.find(
              (s) =>
                String(s.material_type) === String(structuralSteelModalCategory) ||
                materials.find((m) => String(m.id) === String(s.material_type))?.name ===
                  structuralSteelModalCategory
            )?.sample_code || ''
          }
          initialData={testResults[structuralSteelModalCategory]?.StructuralSteelData || {}}
          onApply={async (structuralSteelData) => {
            const categoryToSave = structuralSteelModalCategory;
            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...(testResults[categoryToSave] || {}),
                StructuralSteelData: structuralSteelData,
              },
            };
            setTestResults(updatedResults);
            setStructuralSteelModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
          }}
        />
      )}

      {/* Fine Aggregate Test Input Modal */}
      {fineAggModalCategory && (
        <FineAggregateTestModal
          isOpen={!!fineAggModalCategory}
          onClose={() => setFineAggModalCategory(null)}
          jobCode={jobDetails?.job_code}
          sampleCode={
            samples.find(
              (s) =>
                String(s.material_type) === String(fineAggModalCategory) ||
                materials.find((m) => String(m.id) === String(s.material_type))?.name ===
                  fineAggModalCategory
            )?.sample_code || ''
          }
          initialData={testResults[fineAggModalCategory]?.FineAggData || {}}
          onApply={async (fineAggData) => {
            const categoryToSave = fineAggModalCategory;
            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...(testResults[categoryToSave] || {}),
                FineAggData: fineAggData,
              },
            };
            setTestResults(updatedResults);
            setFineAggModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
          }}
        />
      )}

      {/* Solid/Hollow Blocks Test Input Modal */}
      {solidHollowBlocksModalCategory && (
        <SolidHollowBlockTestModal
          isOpen={!!solidHollowBlocksModalCategory}
          onClose={() => setSolidHollowBlocksModalCategory(null)}
          jobCode={jobDetails?.job_code}
          sampleCode={
            samples.find(
              (s) =>
                String(s.material_type) === String(solidHollowBlocksModalCategory) ||
                materials.find((m) => String(m.id) === String(s.material_type))?.name ===
                  solidHollowBlocksModalCategory
            )?.sample_code || ''
          }
          initialData={
            testResults[solidHollowBlocksModalCategory]?.SolidHollowBlocksData ||
            testResults[solidHollowBlocksModalCategory]?.BlocksData ||
            {}
          }
          onApply={async (solidHollowBlocksData) => {
            const categoryToSave = solidHollowBlocksModalCategory;
            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...(testResults[categoryToSave] || {}),
                SolidHollowBlocksData: solidHollowBlocksData,
                BlocksData: solidHollowBlocksData,
              },
            };
            setTestResults(updatedResults);
            setSolidHollowBlocksModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
          }}
        />
      )}

      {/* Paver Block Test Input Modal */}
      {paverBlockModalCategory && (
        <PaverBlockModal
          isOpen={!!paverBlockModalCategory}
          onClose={() => setPaverBlockModalCategory(null)}
          jobCode={jobDetails?.job_code}
          sampleCode={
            samples.find(
              (s) =>
                String(s.material_type) === String(paverBlockModalCategory) ||
                materials.find((m) => String(m.id) === String(s.material_type))?.name ===
                  paverBlockModalCategory
            )?.sample_code || ''
          }
          initialData={testResults[paverBlockModalCategory]?.PaverBlockData || {}}
          onApply={async (paverBlockData) => {
            const categoryToSave = paverBlockModalCategory;
            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...(testResults[categoryToSave] || {}),
                PaverBlockData: paverBlockData,
              },
            };
            setTestResults(updatedResults);
            setPaverBlockModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
          }}
        />
      )}

      {/* AAC Block Test Input Modal */}
      {aacBlockModalCategory && (
        <AacBlockModal
          isOpen={!!aacBlockModalCategory}
          onClose={() => setAacBlockModalCategory(null)}
          jobCode={jobDetails?.job_code}
          sampleCode={
            samples.find(
              (s) =>
                String(s.material_type) === String(aacBlockModalCategory) ||
                materials.find((m) => String(m.id) === String(s.material_type))?.name ===
                  aacBlockModalCategory
            )?.sample_code || ''
          }
          initialData={testResults[aacBlockModalCategory]?.AacBlockData || {}}
          onApply={async (aacBlockData) => {
            const categoryToSave = aacBlockModalCategory;
            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...(testResults[categoryToSave] || {}),
                AacBlockData: aacBlockData,
              },
            };
            setTestResults(updatedResults);
            setAacBlockModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
          }}
        />
      )}

      {/* Field CBR (California Bearing Ratio) Test Modal */}
      {fieldCbrModalCategory && (
        <FieldCbrModal
          isOpen={!!fieldCbrModalCategory}
          onClose={() => setFieldCbrModalCategory(null)}
          boreholeNo={
            testResults[fieldCbrModalCategory]?.['Field CBR (California Bearing Ratio) Test']?.values?.[
              'Location / Chainage'
            ] ||
            testResults[fieldCbrModalCategory]?.fieldCbr?.metadata?.depth ||
            'Field Point'
          }
          depth={
            testResults[fieldCbrModalCategory]?.['Field CBR (California Bearing Ratio) Test']?.values?.[
              'Depth / Level'
            ] ||
            testResults[fieldCbrModalCategory]?.fieldCbr?.metadata?.depth ||
            ''
          }
          initialData={
            testResults[fieldCbrModalCategory]?.['Field CBR (California Bearing Ratio) Test']?.fieldCbr ||
            testResults[fieldCbrModalCategory]?.['Field CBR (California Bearing Ratio) Test']?.values?.fieldCbr ||
            testResults[fieldCbrModalCategory]?.fieldCbr ||
            {}
          }
          onApply={async (appliedData) => {
            const categoryToSave = fieldCbrModalCategory;
            const { fieldCbr, reportedCbr, condition } = appliedData;
            const testName = 'Field CBR (California Bearing Ratio) Test';
            const catData = testResults[categoryToSave] || {};
            const tData = catData[testName] || {};
            const vals = { ...(tData.values || {}) };

            if (reportedCbr) {
              vals['Observed Result'] = String(reportedCbr);
              vals['Result'] = String(reportedCbr);
            }
            vals['Unit'] = '%';
            vals['Test Standard'] = vals['Test Standard'] || 'IS 2720 (Part 31)';
            vals['Condition'] = condition || 'Soaked';
            if (fieldCbr?.metadata?.depth) {
              vals['Location / Chainage'] = fieldCbr.metadata.depth;
            }
            if (fieldCbr?.metadata?.testStartDate) {
              vals['Test Date'] = fieldCbr.metadata.testStartDate;
            }
            vals['fieldCbr'] = fieldCbr;

            const updatedResults = {
              ...testResults,
              [categoryToSave]: {
                ...catData,
                [testName]: {
                  ...tData,
                  values: vals,
                  fieldCbr: fieldCbr || null,
                },
                fieldCbr: fieldCbr || null,
              },
            };
            setTestResults(updatedResults);
            setFieldCbrModalCategory(null);
            await handleSaveResults(categoryToSave, updatedResults);
            toast({
              title: 'Field CBR Applied & Saved',
              description: `Reported CBR: ${reportedCbr ? `${reportedCbr}%` : '-'} (${condition || 'Soaked'})`,
            });
          }}
        />
      )}
    </div>
  );
};

export default TestingManager;
