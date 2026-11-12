import { describe, it } from 'node:test';
import assert from 'node:assert';
import { parseLaunchCommand, trimApplicationName, stripPoliteEndings } from '../utils/launchCommandParser.ts';

describe('launchCommandParser', () => {
  describe('trimApplicationName', () => {
    it('should trim leading and trailing whitespace', () => {
      assert.strictEqual(trimApplicationName('  Chrome  '), 'Chrome');
    });

    it('should trim punctuation and quotes', () => {
      assert.strictEqual(trimApplicationName('"Chrome"'), 'Chrome');
      assert.strictEqual(trimApplicationName("'Firefox'"), 'Firefox');
      assert.strictEqual(trimApplicationName('(Chrome)'), 'Chrome');
      assert.strictEqual(trimApplicationName('[Firefox]'), 'Firefox');
      assert.strictEqual(trimApplicationName('{Chrome}'), 'Chrome');
    });

    it('should collapse multiple spaces', () => {
      assert.strictEqual(trimApplicationName('Chrome   Browser'), 'Chrome Browser');
    });

    it('should handle empty and whitespace-only strings', () => {
      assert.strictEqual(trimApplicationName(''), '');
      assert.strictEqual(trimApplicationName('   '), '');
    });
  });

  describe('stripPoliteEndings', () => {
    it('should remove "please" from the end', () => {
      assert.strictEqual(stripPoliteEndings('Chrome please'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome PLEASE'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome Please'), 'Chrome');
    });

    it('should remove "pls" from the end', () => {
      assert.strictEqual(stripPoliteEndings('Chrome pls'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome PLS'), 'Chrome');
    });

    it('should remove "thanks" from the end', () => {
      assert.strictEqual(stripPoliteEndings('Chrome thanks'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome THANKS'), 'Chrome');
    });

    it('should remove "thank you" from the end', () => {
      assert.strictEqual(stripPoliteEndings('Chrome thank you'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome Thank You'), 'Chrome');
    });

    it('should remove "for me" from the end', () => {
      assert.strictEqual(stripPoliteEndings('Chrome for me'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome FOR ME'), 'Chrome');
    });

    it('should remove "thank you" variations', () => {
      assert.strictEqual(stripPoliteEndings('Chrome thankyou'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome thank you very much'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome thanks a lot'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome thanks a bunch'), 'Chrome');
    });

    it('should handle punctuation after polite endings', () => {
      assert.strictEqual(stripPoliteEndings('Chrome please!'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome please?'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome thanks.'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome thanks,'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome for me;'), 'Chrome');
    });

    it('should handle comma before polite ending', () => {
      assert.strictEqual(stripPoliteEndings('Chrome, please'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome , please'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome, thanks'), 'Chrome');
    });

    it('should handle multiple polite endings', () => {
      assert.strictEqual(stripPoliteEndings('Chrome please thanks'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome thanks please'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome please, thanks!'), 'Chrome');
    });

    it('should not remove polite words from the middle of the name', () => {
      assert.strictEqual(stripPoliteEndings('Please Login'), 'Please Login');
      assert.strictEqual(stripPoliteEndings('Thank You App'), 'Thank You App');
      assert.strictEqual(stripPoliteEndings('Please Note'), 'Please Note');
    });

    it('should not affect names without polite endings', () => {
      assert.strictEqual(stripPoliteEndings('Chrome'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Visual Studio Code'), 'Visual Studio Code');
      assert.strictEqual(stripPoliteEndings('Windows Terminal'), 'Windows Terminal');
    });

    it('should handle empty and whitespace-only strings', () => {
      assert.strictEqual(stripPoliteEndings(''), '');
      assert.strictEqual(stripPoliteEndings('   '), '');
    });

    it('should handle case insensitivity', () => {
      assert.strictEqual(stripPoliteEndings('Chrome PLEASE'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome Please'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome Please Thanks'), 'Chrome');
    });

    it('should handle pls abbreviation', () => {
      assert.strictEqual(stripPoliteEndings('Chrome pls'), 'Chrome');
      assert.strictEqual(stripPoliteEndings('Chrome plz'), 'Chrome');
    });

    it('should handle extra whitespace', () => {
      assert.strictEqual(stripPoliteEndings('Chrome   please  '), 'Chrome');
      assert.strictEqual(stripPoliteEndings('  Chrome  please  '), 'Chrome');
    });
  });

  describe('parseLaunchCommand', () => {
    it('should parse simple launch commands', () => {
      const result = parseLaunchCommand('open Chrome');
      assert(result !== null);
      assert.strictEqual(result!.command, 'open');
      assert.deepStrictEqual(result!.applicationNames, ['Chrome']);
    });

    it('should handle "launch" alias', () => {
      const result = parseLaunchCommand('launch Firefox');
      assert(result !== null);
      assert.strictEqual(result!.command, 'launch');
      assert.deepStrictEqual(result!.applicationNames, ['Firefox']);
    });

    it('should handle "start" alias', () => {
      const result = parseLaunchCommand('start Calculator');
      assert(result !== null);
      assert.strictEqual(result!.command, 'start');
      assert.deepStrictEqual(result!.applicationNames, ['Calculator']);
    });

    it('should handle "run" alias', () => {
      const result = parseLaunchCommand('run Notepad');
      assert(result !== null);
      assert.strictEqual(result!.command, 'run');
      assert.deepStrictEqual(result!.applicationNames, ['Notepad']);
    });

    it('should handle "execute" alias', () => {
      const result = parseLaunchCommand('execute Terminal');
      assert(result !== null);
      assert.strictEqual(result!.command, 'execute');
      assert.deepStrictEqual(result!.applicationNames, ['Terminal']);
    });

    it('should handle multiple applications separated by comma', () => {
      const result = parseLaunchCommand('open Chrome, Firefox');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Chrome', 'Firefox']);
    });

    it('should handle multiple applications separated by "and"', () => {
      const result = parseLaunchCommand('open Chrome and Firefox');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Chrome', 'Firefox']);
    });

    it('should strip polite endings from application names', () => {
      const result = parseLaunchCommand('open Chrome please');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Chrome']);
    });

    it('should strip "please" with different casing', () => {
      const result = parseLaunchCommand('open Firefox PLEASE');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Firefox']);
    });

    it('should strip "for me"', () => {
      const result = parseLaunchCommand('start Calculator for me');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Calculator']);
    });

    it('should strip "thanks" with punctuation', () => {
      const result = parseLaunchCommand('run Notepad, thanks!');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Notepad']);
    });

    it('should strip "thank you"', () => {
      const result = parseLaunchCommand('open Spotify thank you!');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Spotify']);
    });

    it('should strip multiple polite endings', () => {
      const result = parseLaunchCommand('open Chrome please thanks');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Chrome']);
    });

    it('should handle "thank you" variations', () => {
      const result = parseLaunchCommand('open Spotify thank you very much');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Spotify']);
    });

    it('should handle "pls" abbreviation', () => {
      const result = parseLaunchCommand('open Chrome pls');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Chrome']);
    });

    it('should preserve legitimate application names with "please" in them', () => {
      const result = parseLaunchCommand('open Please Login');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Please Login']);
    });

    it('should preserve legitimate application names with "thank you" in them', () => {
      const result = parseLaunchCommand('open Thank You App');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Thank You App']);
    });

    it('should preserve "Visual Studio Code" unchanged', () => {
      const result = parseLaunchCommand('open Visual Studio Code');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Visual Studio Code']);
    });

    it('should preserve "Windows Terminal" unchanged', () => {
      const result = parseLaunchCommand('open Windows Terminal');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Windows Terminal']);
    });

    it('should handle multiple applications with polite endings', () => {
      const result = parseLaunchCommand('open Chrome please, Firefox thanks');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Chrome', 'Firefox']);
    });

    it('should reject empty input', () => {
      const result = parseLaunchCommand('');
      assert.strictEqual(result, null);
    });

    it('should reject input without launch command', () => {
      const result = parseLaunchCommand('Chrome please');
      assert.strictEqual(result, null);
    });

    it('should preserve "Thank You" as legitimate application name (ambiguous case)', () => {
      const result = parseLaunchCommand('open Thank You');
      assert(result !== null);
      // "Thank You" is a legitimate app name - should NOT be stripped to empty
      assert.deepStrictEqual(result!.applicationNames, ['Thank You']);
    });

    it('should preserve "Thank You" with comma and thanks (app name + polite ending)', () => {
      const result = parseLaunchCommand('open Thank You, thanks');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Thank You']);
    });

    it('should preserve "Please Login" as legitimate application name', () => {
      const result = parseLaunchCommand('open Please Login');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Please Login']);
    });

    it('should preserve "Thank You App" as legitimate application name', () => {
      const result = parseLaunchCommand('open Thank You App');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Thank You App']);
    });

    it('should reject application names that become empty after stripping', () => {
      const result = parseLaunchCommand('open please');
      assert.strictEqual(result, null);
    });

    it('should handle aliases like "opn", "launc", "strt", "runn", "exect"', () => {
      const result = parseLaunchCommand('opn Chrome');
      assert(result !== null);
      assert.strictEqual(result!.command, 'open');
      assert.deepStrictEqual(result!.applicationNames, ['Chrome']);
    });

    it('should handle extra whitespace', () => {
      const result = parseLaunchCommand('  open   Chrome  please  ');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Chrome']);
    });

    it('should deduplicate consecutive duplicate words', () => {
      const result = parseLaunchCommand('open Chrome Chrome');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Chrome']);
    });

    it('should not deduplicate non-consecutive duplicate words', () => {
      const result = parseLaunchCommand('open Chrome Browser Chrome');
      assert(result !== null);
      assert.deepStrictEqual(result!.applicationNames, ['Chrome Browser Chrome']);
    });
  });

});
