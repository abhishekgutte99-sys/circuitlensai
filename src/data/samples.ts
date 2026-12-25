import type { SampleBoard } from "../types/circuit";

export const SAMPLE_BOARDS: SampleBoard[] = [
  {
    id: "sample-esp32-breadboard",
    label: "ESP32 + HC-SR04 Breadboard",
    mode: "breadboard",
    description: "Ultrasonic sensor and LED indicator wired to an ESP32 DevKit.",
    imageUrl: "/src/assets/images/sample_breadboard_1798212202108.jpg",
    suggestedHint:
      "Check ESP32 GPIO voltage tolerance vs HC-SR04 Echo pin and verify LED current-limiting resistor.",
  },
  {
    id: "sample-opamp-schematic",
    label: "LM741 Op-Amp & RC Filter",
    mode: "schematic",
    description: "Lab notebook schematic showing inverting gain stage and low-pass filter.",
    imageUrl: "/src/assets/images/sample_schematic_1798212203529.jpg",
    suggestedHint:
      "Verify the closed-loop gain calculation and the RC cutoff frequency f_c.",
  },
  {
    id: "sample-atmega-pcb",
    label: "ATmega328P Diagnostic PCB",
    mode: "pcb",
    description: "LM7805 5V regulator, 16 MHz crystal, ATmega328P DIP IC, and UART headers.",
    imageUrl: "/src/assets/images/sample_pcb_1798212203161.jpg",
    suggestedHint:
      "Inspect the LM7805 input/output decoupling capacitors, silkscreen labels, and reset circuitry.",
  },
];
