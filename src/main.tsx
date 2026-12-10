import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { CampaignTestPage } from './components/CampaignTestPage';
import './index.css';
import './workspace-design.css';

const params = new URLSearchParams(window.location.search);
const testSlug = params.get('testQr');
createRoot(document.getElementById('root')!).render(
  testSlug === null ? <App /> : <CampaignTestPage slug={testSlug} sample={params.get('sample') === '1'} />
);
