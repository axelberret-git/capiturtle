// Lints the root-level files (tooling configs). Each workspace package has its own eslint.config.
import node from '@capiturtle/config/eslint/node';

export default [{ ignores: ['apps/**', 'packages/**'] }, ...node];
