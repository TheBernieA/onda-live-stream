import '../studio/styles.css';
import { createRoot } from 'react-dom/client';
import { StreamEncoder } from '../encoder/encoder';
import { ProgramApp } from '../studio/program/ProgramApp';

// The GPU pipeline's hardware encoder (its worker starts only when main asks for a probe or an
// encode, so on the CPU pipeline it never runs). Frames never leave the GPU.
const encoder = new StreamEncoder(window.ondaProgram.encoder);
let probed = '';
window.ondaProgram.onProbe((cfg) => {
  const key = JSON.stringify(cfg);
  if (key === probed) return;
  probed = key;
  encoder.probe(cfg);
});

const root = document.getElementById('root');
if (root) createRoot(root).render(<ProgramApp />);
