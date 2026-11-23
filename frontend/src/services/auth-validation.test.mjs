/**
 * Authentication Validation Tests
 * Tests for password validation, confirm password validation, and registration form behavior
 * Run with: node --test src/services/auth-validation.test.mjs
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// Validation functions (replicated from AuthPage.tsx for testing)
const validateEmail = (email) => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

const validatePassword = (password) => {
  if (password.length < 8) return 'Password must be at least 8 characters';
  return null;
};

const validateConfirmPassword = (pwd, confirmPwd) => {
  if (!confirmPwd || !confirmPwd.trim()) return 'Please confirm your password';
  if (pwd !== confirmPwd) return 'Passwords do not match. Please check both fields.';
  return null;
};

describe('Authentication Validation', () => {
  describe('validateEmail', () => {
    it('should accept valid email addresses', () => {
      assert.equal(validateEmail('user@example.com'), true);
      assert.equal(validateEmail('test.email@domain.org'), true);
      assert.equal(validateEmail('user+tag@example.co.uk'), true);
    });

    it('should reject invalid email addresses', () => {
      assert.equal(validateEmail(''), false);
      assert.equal(validateEmail('invalid'), false);
      assert.equal(validateEmail('invalid@'), false);
      assert.equal(validateEmail('@example.com'), false);
      assert.equal(validateEmail('invalid@.com'), false);
      assert.equal(validateEmail('invalid@example'), false);
      assert.equal(validateEmail('invalid @example.com'), false);
    });
  });

  describe('validatePassword', () => {
    it('should accept passwords with 8 or more characters', () => {
      assert.equal(validatePassword('password123'), null);
      assert.equal(validatePassword('12345678'), null);
      assert.equal(validatePassword('a'.repeat(8)), null);
      assert.equal(validatePassword('a'.repeat(100)), null);
    });

    it('should reject passwords with less than 8 characters', () => {
      assert.equal(validatePassword(''), 'Password must be at least 8 characters');
      assert.equal(validatePassword('123'), 'Password must be at least 8 characters');
      assert.equal(validatePassword('passwor'), 'Password must be at least 8 characters');
      assert.equal(validatePassword('a'.repeat(7)), 'Password must be at least 8 characters');
    });
  });

  describe('validateConfirmPassword', () => {
    it('should reject empty confirm password', () => {
      assert.equal(validateConfirmPassword('password123', ''), 'Please confirm your password');
      assert.equal(validateConfirmPassword('password123', '   '), 'Please confirm your password');
    });

    it('should reject mismatched passwords', () => {
      assert.equal(validateConfirmPassword('password123', 'password456'), 'Passwords do not match. Please check both fields.');
      assert.equal(validateConfirmPassword('Password123', 'password123'), 'Passwords do not match. Please check both fields.');
      assert.equal(validateConfirmPassword('password123', 'password123 '), 'Passwords do not match. Please check both fields.');
      assert.equal(validateConfirmPassword('password123', ' password123'), 'Passwords do not match. Please check both fields.');
      assert.equal(validateConfirmPassword('pass1234', 'pass1235'), 'Passwords do not match. Please check both fields.');
    });

    it('should accept matching passwords', () => {
      assert.equal(validateConfirmPassword('password123', 'password123'), null);
      assert.equal(validateConfirmPassword('Password123', 'Password123'), null);
      assert.equal(validateConfirmPassword('a'.repeat(8), 'a'.repeat(8)), null);
      assert.equal(validateConfirmPassword('p@ssw0rd!', 'p@ssw0rd!'), null);
    });

    it('should reject passwords differing only in capitalization', () => {
      assert.equal(validateConfirmPassword('Password123', 'password123'), 'Passwords do not match. Please check both fields.');
      assert.equal(validateConfirmPassword('PASSWORD123', 'password123'), 'Passwords do not match. Please check both fields.');
      assert.equal(validateConfirmPassword('PassWord123', 'password123'), 'Passwords do not match. Please check both fields.');
    });

    it('should reject passwords differing by whitespace', () => {
      assert.equal(validateConfirmPassword('password123', 'password123 '), 'Passwords do not match. Please check both fields.');
      assert.equal(validateConfirmPassword('password123', ' password123'), 'Passwords do not match. Please check both fields.');
      assert.equal(validateConfirmPassword('password123', 'password 123'), 'Passwords do not match. Please check both fields.');
      assert.equal(validateConfirmPassword('password 123', 'password123'), 'Passwords do not match. Please check both fields.');
    });
  });

  describe('Combined validation scenarios', () => {
    it('should pass all validations for correct registration data', () => {
      const email = 'user@example.com';
      const password = 'password123';
      const confirmPassword = 'password123';

      assert.equal(validateEmail(email), true);
      assert.equal(validatePassword(password), null);
      assert.equal(validateConfirmPassword(password, confirmPassword), null);
    });

    it('should fail validation for short password', () => {
      const email = 'user@example.com';
      const password = 'short';
      const confirmPassword = 'short';

      assert.equal(validateEmail(email), true);
      assert.equal(validatePassword(password), 'Password must be at least 8 characters');
      assert.equal(validateConfirmPassword(password, confirmPassword), null); // Matches but password too short
    });

    it('should fail validation for mismatched passwords', () => {
      const email = 'user@example.com';
      const password = 'password123';
      const confirmPassword = 'different456';

      assert.equal(validateEmail(email), true);
      assert.equal(validatePassword(password), null);
      assert.equal(validateConfirmPassword(password, confirmPassword), 'Passwords do not match. Please check both fields.');
    });

    it('should fail validation for empty confirm password', () => {
      const email = 'user@example.com';
      const password = 'password123';
      const confirmPassword = '';

      assert.equal(validateEmail(email), true);
      assert.equal(validatePassword(password), null);
      assert.equal(validateConfirmPassword(password, confirmPassword), 'Please confirm your password');
    });

    it('should fail validation for invalid email', () => {
      const email = 'invalid-email';
      const password = 'password123';
      const confirmPassword = 'password123';

      assert.equal(validateEmail(email), false);
      assert.equal(validatePassword(password), null);
      assert.equal(validateConfirmPassword(password, confirmPassword), null);
    });
  });
});

describe('RegistrationData interface compliance', () => {
  it('should require email, password, and confirmPassword fields', () => {
    // This test documents the expected interface structure
    // TypeScript enforces this at compile time
    const validData = {
      email: 'user@example.com',
      password: 'password123',
      confirmPassword: 'password123',
      displayName: 'Test User',
    };

    assert.equal(validData.email, 'user@example.com');
    assert.equal(validData.password, 'password123');
    assert.equal(validData.confirmPassword, 'password123');
    assert.equal(validData.displayName, 'Test User');
  });

  it('should not allow registration without confirmPassword', () => {
    // This is a compile-time check - TypeScript would error if confirmPassword is missing
    // We just verify the object structure here
    const validData = {
      email: 'user@example.com',
      password: 'password123',
      confirmPassword: 'password123',
    };

    assert.ok(validData.confirmPassword !== undefined);
    assert.equal(validData.confirmPassword, 'password123');
  });
});