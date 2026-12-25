export type DetectedMode =
  | "breadboard"
  | "schematic"
  | "component"
  | "pcb"
  | "unknown";

export type SignalType =
  | "power"
  | "ground"
  | "analog"
  | "digital"
  | "i2c"
  | "spi"
  | "uart"
  | "clock"
  | "other";

export type ConfidenceLevel = "High" | "Medium" | "Low";

export type FaultSeverity = "critical" | "warning" | "info";

export interface DetectedComponent {
  name: string;
  valueOrSpec: string;
  role: string;
  confidence: ConfidenceLevel;
}

export interface CircuitConnection {
  from: string;
  to: string;
  signalType: SignalType;
  notes?: string;
}

export interface FaultItem {
  severity: FaultSeverity;
  title: string;
  description: string;
  fix: string;
}

export interface FormulaItem {
  title: string;
  equation: string;
  explanation: string;
}

export interface VerificationStep {
  id: string;
  title: string;
  tool: string;
  instruction: string;
  expectedReading: string;
}

export interface CircuitAnalysis {
  detectedMode: DetectedMode;
  title: string;
  summary: string;
  components: DetectedComponent[];
  connections: CircuitConnection[];
  faultsAndWarnings: FaultItem[];
  formulaeAndTheory: FormulaItem[];
  nextSteps: VerificationStep[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

export interface CapturedFrame {
  id: string;
  label: string;
  imageUrl: string; // data URL or bundled asset path
  mimeType: string;
  capturedAt: number;
  width?: number;
  height?: number;
  source: "camera" | "upload" | "sample";
  analysis: CircuitAnalysis | null;
  checkedSteps: string[];
  chatMessages: ChatMessage[];
  status: "queued" | "analyzing" | "ready" | "error";
  errorMessage?: string;
}

export interface SampleBoard {
  id: string;
  label: string;
  mode: DetectedMode;
  description: string;
  imageUrl: string;
  suggestedHint: string;
}

export type DiagnosticTabId =
  | "components"
  | "connections"
  | "faults"
  | "theory";

export type WorkspaceView = "capture" | "diagnostics";
