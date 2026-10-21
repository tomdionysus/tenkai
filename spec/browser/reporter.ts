// A Vitest reporter that writes each event as a line of JSON on stdout, for spec/browser/server.js to pass to
// the page as it happens. The total grows as each spec file is collected.
const out = (event, data) => process.stdout.write(JSON.stringify({ event, ...data }) + '\n')

export default class LineReporter {
  total = 0

  onTestModuleCollected (module) {
    this.total += [...module.children.allTests()].length
    out('started', { total: this.total })
  }

  onTestSuiteReady (suite) { out('suite', { id: suite.id, name: suite.name, full: suite.fullName }) }

  onTestCaseResult (test) {
    const r = test.result()
    out('spec', {
      name: test.name,
      full: test.fullName,
      status: r.state === 'skipped' ? 'pending' : r.state,
      failures: (r.errors || []).map((f) => f.message + '\n' + (f.stack || '').split('\n').slice(0, 4).join('\n'))
    })
  }

  onTestRunEnd (modules, errors, reason) { out('done', { status: reason }) }
}
