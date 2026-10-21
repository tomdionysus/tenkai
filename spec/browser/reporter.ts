// A Vitest reporter that writes each event as a line of JSON on stdout, for spec/browser/server.ts to pass to
// the page as it happens. The total grows as each spec file is collected.
import type { Reporter, TestCase, TestModule, TestRunEndReason, TestSuite } from 'vitest/node'

const out = (event: string, data: object) => process.stdout.write(JSON.stringify({ event, ...data }) + '\n')

export default class LineReporter implements Reporter {
  declare total: number

  constructor () {
    this.total = 0
  }

  onTestModuleCollected (module: TestModule): void {
    this.total += [...module.children.allTests()].length
    out('started', { total: this.total })
  }

  onTestSuiteReady (suite: TestSuite): void { out('suite', { id: suite.id, name: suite.name, full: suite.fullName }) }

  onTestCaseResult (test: TestCase): void {
    const r = test.result()
    out('spec', {
      name: test.name,
      full: test.fullName,
      status: r.state === 'skipped' ? 'pending' : r.state,
      failures: (r.errors || []).map((f) => f.message + '\n' + (f.stack || '').split('\n').slice(0, 4).join('\n'))
    })
  }

  onTestRunEnd (modules: ReadonlyArray<TestModule>, errors: ReadonlyArray<unknown>, reason: TestRunEndReason): void { out('done', { status: reason }) }
}
