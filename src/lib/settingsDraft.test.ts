import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Workspace } from '../types/expolead';
import { createSettingsDraft, buildSettingsPatch, validateSettingsDraft } from './settingsDraft';

const workspace = {
  id:'test-workspace',ownerId:'owner',expectedEvents:'1–3',teamSize:'5',plan:'free',primaryColor:'#191A1E',accentColor:'#ACB3F6',whatsappConnected:false,whatsappNumber:'',emailSender:'',checklistCompleted:[],pipelineStages:[],
  name:'Example company', industry:'Manufacturing', website:'https://example.com', primaryContact:'Alex', retentionDays:365, primaryChannel:'both',
  scoringRules:{seniorityPoints:22,companyPoints:12,quotationInterestPoints:24,resourcePerItemPoints:10,qualifyingAnswerPoints:10,hotThreshold:75,warmThreshold:45},
  integrations:{google_calendar:{connected:true,accountEmail:'alex@example.com'},calendar_preferences:{connected:true,defaultDurationMinutes:30,preferredProvider:'google',includeBoothLocation:true,lastSync:'Today'}},
} as Workspace;

test('unchanged drafts do not write workspace fields', () => {
  const draft = createSettingsDraft(workspace);
  assert.deepEqual(buildSettingsPatch(draft,draft,workspace),{});
});
test('meeting edits preserve calendar connections and integration metadata', () => {
  const saved = createSettingsDraft(workspace);
  const draft = structuredClone(saved);
  draft.preferences.defaultDurationMinutes = 45;
  const patch = buildSettingsPatch(draft,saved,workspace);
  assert.deepEqual(patch.integrations?.google_calendar,workspace.integrations.google_calendar);
  assert.equal(patch.integrations?.calendar_preferences.lastSync,'Today');
  assert.equal(patch.integrations?.calendar_preferences.defaultDurationMinutes,45);
  assert.equal(patch.scoringRules,undefined);
  assert.equal(patch.name,undefined);
});
test('edits across groups are included in one patch', () => {
  const saved = createSettingsDraft(workspace);
  const draft = structuredClone(saved);
  draft.profile.name = 'Updated company';
  draft.scoring.hotThreshold = 80;
  draft.preferences.primaryChannel = 'email';
  const patch = buildSettingsPatch(draft,saved,workspace);
  assert.equal(patch.name,'Updated company');
  assert.equal(patch.scoringRules?.hotThreshold,80);
  assert.equal(patch.primaryChannel,'email');
  assert.equal(patch.plan,undefined);
});
test('invalid thresholds and retention periods cannot be saved', () => {
  const draft = createSettingsDraft(workspace);
  assert.equal(validateSettingsDraft(draft),null);
  draft.scoring.hotThreshold = draft.scoring.warmThreshold;
  assert.match(validateSettingsDraft(draft)!,/hot threshold/);
  draft.scoring.hotThreshold = 75;
  draft.profile.retentionDays = 0;
  assert.match(validateSettingsDraft(draft)!,/retention/);
});
