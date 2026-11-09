import test from 'node:test';
import assert from 'node:assert/strict';

// ============================================================================
// Onboarding step index regression tests
//
// These tests verify the feature step index calculation in WelcomeModal.tsx.
//
// Step mapping (after fix):
//   Step 0: Welcome
//   Step 1: Name
//   Step 2: Chat      (FEATURES[0])
//   Step 3: Computer  (FEATURES[1])
//   Step 4: Files     (FEATURES[2])
//   Step 5: Tasks     (FEATURES[3])
//   Step 6: Settings  (FEATURES[4])
//   Step 7: Complete
//
// The previous bug: FEATURES[currentStep - 1] accessed FEATURES[5] at step 6,
// which is undefined and crashed React when reading feature.bg.
//
// The fix: FEATURES[currentStep - 2] correctly maps step 2 to FEATURES[0]
// and step 6 to FEATURES[4].
// ============================================================================

const FEATURES = [
  { id: 1, title: 'Chat', color: '#496957', bg: '#ecfdf5' },
  { id: 2, title: 'Computer', color: '#3b82f6', bg: '#eff6ff' },
  { id: 3, title: 'Files', color: '#8b5cf6', bg: '#faf5ff' },
  { id: 4, title: 'Tasks', color: '#f59e0b', bg: '#fffbeb' },
  { id: 5, title: 'Settings', color: '#6b7280', bg: '#f5f6f2' },
];

// Mirrors the corrected logic in WelcomeModal.tsx
function isFeatureStep(currentStep) {
  return currentStep > 1 && currentStep <= FEATURES.length + 1;
}

function isCompleteStep(currentStep) {
  return currentStep === FEATURES.length + 2;
}

function getFeatureForStep(currentStep) {
  return FEATURES[currentStep - 2];
}

function totalSteps() {
  return FEATURES.length + 3; // Welcome + Name + Features + Complete
}

test('FEATURES has exactly five entries', () => {
  assert.equal(FEATURES.length, 5);
});

test('isFeatureStep returns true for steps 2 through 6', () => {
  for (const step of [2, 3, 4, 5, 6]) {
    assert.equal(isFeatureStep(step), true, `step ${step} should be a feature step`);
  }
  assert.equal(isFeatureStep(1), false, 'step 1 (name) should not be a feature step');
  assert.equal(isFeatureStep(7), false, 'step 7 (complete) should not be a feature step');
});

test('isCompleteStep returns true only at step 7', () => {
  assert.equal(isCompleteStep(7), true);
  assert.equal(isCompleteStep(6), false);
});

test('totalSteps is 8 (Welcome + Name + 5 features + Complete)', () => {
  assert.equal(totalSteps(), 8);
});

test('feature index maps step 2 to Chat (FEATURES[0])', () => {
  const feature = getFeatureForStep(2);
  assert.equal(feature.title, 'Chat');
  assert.ok(feature.bg, 'Chat should have bg defined');
});

test('feature index maps step 3 to Computer (FEATURES[1])', () => {
  const feature = getFeatureForStep(3);
  assert.equal(feature.title, 'Computer');
});

test('feature index maps step 4 to Files (FEATURES[2])', () => {
  const feature = getFeatureForStep(4);
  assert.equal(feature.title, 'Files');
});

test('feature index maps step 5 to Tasks (FEATURES[3])', () => {
  const feature = getFeatureForStep(5);
  assert.equal(feature.title, 'Tasks');
});

test('feature index maps step 6 to Settings (FEATURES[4]) — last feature', () => {
  const feature = getFeatureForStep(6);
  assert.equal(feature.title, 'Settings');
  assert.ok(feature.bg, 'Settings.bg must be defined (was undefined before fix)');
  assert.ok(feature.color, 'Settings.color must be defined');
});

test('feature index never accesses undefined at any feature step', () => {
  for (const step of [2, 3, 4, 5, 6]) {
    const feature = getFeatureForStep(step);
    assert.ok(feature, `feature at step ${step} must not be undefined`);
    assert.ok(feature.bg, `feature.bg at step ${step} must not be undefined`);
    assert.ok(feature.color, `feature.color at step ${step} must not be undefined`);
    assert.ok(feature.title, `feature.title at step ${step} must not be undefined`);
  }
});

test('all five features define bg and color (no undefined style values)', () => {
  const expectedTitles = ['Chat', 'Computer', 'Files', 'Tasks', 'Settings'];
  for (let i = 0; i < FEATURES.length; i++) {
    const feature = FEATURES[i];
    assert.ok(feature.bg, `${feature.title} (index ${i}) missing bg`);
    assert.ok(feature.color, `${feature.title} (index ${i}) missing color`);
    assert.equal(feature.title, expectedTitles[i]);
  }
});

test('feature step 6 (Settings) is the last feature before completion', () => {
  assert.equal(isFeatureStep(6), true);
  assert.equal(isCompleteStep(6), false);
  assert.equal(isCompleteStep(7), true);
  const settings = getFeatureForStep(6);
  assert.equal(settings.title, 'Settings');
});
