import assert from 'node:assert/strict';
import test from 'node:test';
import {gapLimit, historyAgents, historyWindow, responseSeries} from '../src/domain/monitors/response-history.ts';
import {buildMetricChartData} from '../src/domain/agents/server-chart-view-model.ts';

const series = (id, name, data) => ({name: 'response_time', labels: {agent_id: id, agent_name: name}, data});
const point = (timestamp, value) => ({timestamp, value});

test('historical agents remain selectable when the latest cache is empty', () => {
    const history = [series('hk', 'Hong Kong', []), series('hk', 'HK', []), series('tokyo', '', [])];
    assert.deepEqual(historyAgents([], history), [{id: 'hk', name: 'Hong Kong'}, {id: 'tokyo', name: 'tokyo'}]);
    assert.equal(historyAgents([{agentId: 'hk', agentName: 'HK-01'}], history)[0].name, 'HK-01');
});

test('single sample and zero response survive filtering without inventing values', () => {
    const history = [series('a', 'A', [point(1000, 0)]), series('b', 'B', [point(2000, 50)])];
    const filtered = responseSeries(history, new Set(['a']));
    assert.deepEqual(buildMetricChartData(filtered, ['agent_a']), [{timestamp: 1000, agent_a: 0}]);
});

test('retain peaks and break the curve during a long gap', () => {
    const history = [series('a', 'A', [point(1000, 10), point(61000, 900), point(601000, 20)])];
    const filtered = responseSeries(history, new Set(['a']));
    const rows = buildMetricChartData(filtered, ['agent_a'], undefined, gapLimit(60, 43200000));
    assert.deepEqual(rows.map(row => row.agent_a), [10, 900, null, 20]);
    assert.ok(gapLimit(60, 604800000) >= 600000);
});

test('respect requested date limits even when the series ends early', () => {
    assert.deepEqual(historyWindow('1000-9000'), [1000, 9000]);
    assert.deepEqual(historyWindow('custom', 2000, 8000), [2000, 8000]);
    assert.equal(historyWindow('12h'), undefined);
});
