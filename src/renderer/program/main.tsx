import '@fontsource-variable/inter';
import '../studio/styles.css';
import { createRoot } from 'react-dom/client';
import { ProgramApp } from '../studio/program/ProgramApp';

const root = document.getElementById('root');
if (root) createRoot(root).render(<ProgramApp />);
