import ts from 'typescript-eslint'
export default [{ignores:['**/dist/**']},{files:['**/*.ts','**/*.tsx'],languageOptions:{parser:ts.parser},rules:{'no-debugger':'error','no-unreachable':'error','no-constant-condition':'error','no-dupe-keys':'error'}}]
