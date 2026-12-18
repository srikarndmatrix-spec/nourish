import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules enforces auth, ownership, validation, and size invariants', () => {
  assert.ok(fs.existsSync(rulesPath), 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match\s*\/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rules, /request\.auth\s*!=\s*null/);
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rules, /request\.auth\.uid\s*==\s*userId/);

  // Root /users listing is denied; every subcollection list filters by ownerId
  assert.match(rules, /allow list:\s*if false;/);
  const listBlocks = rules.match(/allow list:[^;]+;/g) ?? [];
  assert.equal(listBlocks.length, 6);
  for (const block of listBlocks.slice(1)) {
    assert.match(block, /isVerifiedOwner\(userId\)/);
    assert.match(block, /resource\.data\.ownerId\s*==\s*request\.auth\.uid/);
    assert.ok(!block.includes('resource == null'), 'allow list must not bypass ownerId on null');
  }

  // Validation helpers present and invoked on every update with immutability and server timestamps
  for (const helper of [
    'isValidUserProfile',
    'isValidRecipe',
    'isValidMealSlot',
    'isValidGroceryWeek',
    'isValidCustomItem',
    'isValidCalorieLog',
  ]) {
    assert.ok(rules.includes(`function ${helper}(`), `Missing helper ${helper}`);
  }

  const updateBlocks = rules.match(/allow update:[^;]+;/g) ?? [];
  assert.equal(updateBlocks.length, 6);
  for (const block of updateBlocks) {
    assert.match(
      block,
      /isValid(UserProfile|Recipe|MealSlot|GroceryWeek|CustomItem|CalorieLog)\(incoming\(\)/,
    );
    assert.match(block, /affectedKeys\(\)\.hasOnly\(/);
    assert.match(block, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
    assert.match(block, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
    assert.match(block, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  }

  const createBlocks = rules.match(/allow create:[^;]+;/g) ?? [];
  assert.equal(createBlocks.length, 6);
  for (const block of createBlocks) {
    assert.match(block, /incoming\(\)\.createdAt\s*==\s*request\.time/);
    assert.match(block, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  }

  // Path ID hardening, relational guards, and bounded list sizes
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /hasParentUser\(userId\)/);
  assert.match(rules, /hasRecipe\(userId,\s*incoming\(\)\.recipeId\)/);
  assert.ok(rules.includes('data.ingredients.size() <= 40'));
  assert.ok(rules.includes('data.steps.size() <= 30'));
  assert.ok(rules.includes('data.checkedKeys.size() <= 200'));
  assert.ok(rules.includes('data.calories >= 1'));
  assert.ok(rules.includes('data.calories <= 10000'));
  assert.ok(rules.includes('data.notes.size() <= 200'));
  assert.ok(rules.includes('data.dailyCalorieGoal >= 500'));
  assert.ok(rules.includes('data.dailyCalorieGoal <= 15000'));
  assert.ok(rules.includes('function isValidTheme(val)'));
  assert.ok(rules.includes('function isValidLanguage(val)'));
  assert.ok(rules.includes("['light', 'dark', 'system']"));
  assert.ok(rules.includes("['en', 'hi', 'te', 'es', 'fr']"));
  assert.ok(rules.includes('isValidTheme(data.theme)'));
  assert.ok(rules.includes('isValidLanguage(data.language)'));
});

test('firebase-blueprint.json aligns with Firestore collection paths and maxLength caps', () => {
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
  assert.deepEqual(Object.keys(blueprint.firestore).sort(), [
    '/users/{userId}',
    '/users/{userId}/calorieLogs/{logId}',
    '/users/{userId}/customItems/{itemId}',
    '/users/{userId}/groceryWeeks/{weekKey}',
    '/users/{userId}/mealSlots/{slotId}',
    '/users/{userId}/recipes/{recipeId}',
  ]);
  assert.deepEqual(blueprint.entities.UserProfile.properties.theme.enum, ['light', 'dark', 'system']);
  assert.deepEqual(blueprint.entities.UserProfile.properties.language.enum, ['en', 'hi', 'te', 'es', 'fr']);
  assert.equal(blueprint.entities.Recipe.properties.title.maxLength, 100);
  assert.equal(blueprint.entities.Recipe.properties.description.maxLength, 280);
  assert.equal(blueprint.entities.CustomGroceryItem.properties.name.maxLength, 100);
  assert.equal(blueprint.entities.CalorieLog.properties.name.maxLength, 100);
  assert.equal(blueprint.entities.CalorieLog.properties.portion.maxLength, 40);
  assert.equal(blueprint.entities.CalorieLog.properties.notes.maxLength, 200);
});
