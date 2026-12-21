/**
 * ESLint (flat) config for the SocialMate n8n community node.
 * Uses eslint-plugin-n8n-nodes-base — the same ruleset n8n applies when
 * verifying community nodes for the registry.
 */
const tsParser = require('@typescript-eslint/parser');
const n8nNodesBase = require('eslint-plugin-n8n-nodes-base');

const preset = (name) => n8nNodesBase.configs[name].rules;

module.exports = [
	{ linterOptions: { reportUnusedDisableDirectives: 'off' } },
	{ ignores: ['**/*.js', '**/node_modules/**', '**/dist/**'] },
	{
		languageOptions: {
			parser: tsParser,
			sourceType: 'module',
			parserOptions: { extraFileExtensions: ['.json'] },
		},
	},
	{
		files: ['package.json'],
		plugins: { 'n8n-nodes-base': n8nNodesBase },
		rules: {
			...preset('community'),
			'n8n-nodes-base/community-package-json-name-still-default': 'off',
		},
	},
	{
		files: ['credentials/**/*.ts'],
		plugins: { 'n8n-nodes-base': n8nNodesBase },
		rules: {
			...preset('credentials'),
			// Main-repo-only rule (per its own description) and it conflicts with
			// `documentation-url-not-http-url`. A full https URL is correct for a
			// community package.
			'n8n-nodes-base/cred-class-field-documentation-url-miscased': 'off',
		},
	},
	{
		files: ['nodes/**/*.ts'],
		plugins: { 'n8n-nodes-base': n8nNodesBase },
		rules: {
			...preset('nodes'),
			// These legacy rules demand the string literal 'main'; n8n's verification
			// scanner (@n8n/scan-community-package, rule
			// @n8n/community-nodes/node-connection-type-literal) requires
			// NodeConnectionTypes.Main instead. The scanner is the submission gate.
			'n8n-nodes-base/node-class-description-inputs-wrong-regular-node': 'off',
			'n8n-nodes-base/node-class-description-outputs-wrong': 'off',
		},
	},
];
