import assert from 'node:assert/strict';
import test from 'node:test';
import {compareAgents, matchesAgent, resourceLevel, hasAgentResourcePressure} from '../src/domain/agents/agent-view-model.ts';

test('resource colors and pressure summary share the critical threshold', () => {
    assert.deepEqual([74.9, 75, 81.5, 90].map(resourceLevel), ['normal', 'warning', 'warning', 'danger']);
    const agent = {status: 1, metrics: {memory: {usagePercent: 90}}};
    assert.equal(hasAgentResourcePressure(agent), true);
    assert.equal(hasAgentResourcePressure({...agent, status: 0}), false);
});

test('search only matches visible identity fields', () => {
    const agent = {name: 'HK-01', hostname: 'private', ip: '192.0.2.1', tags: ['Linux']};
    assert.equal(matchesAgent(agent, 'hk'), true);
    assert.equal(matchesAgent(agent, 'linux'), true);
    assert.equal(matchesAgent(agent, 'private'), false);
    assert.equal(matchesAgent(agent, '192.'), false);
});

test('missing and offline metrics sort last in either direction', () => {
    const online = {status: 1, metrics: {cpu: {usagePercent: 0}}};
    for (const ascending of [true, false]) {
        const sort = {key: 'cpu', ascending};
        assert.ok(compareAgents(online, {...online, status: 0}, sort) < 0);
        assert.ok(compareAgents(online, {status: 1}, sort) < 0);
    }
    assert.ok(compareAgents({name: 'node2'}, {name: 'node10'}, {key: 'name', ascending: true}) < 0);
});
