import type {Agent, LatestMetrics} from '../../types';

export interface AgentWithMetrics extends Agent {
    metrics?: LatestMetrics;
}

export const isAgentOnline = (agent: Pick<Agent, 'status'> | null | undefined): boolean => agent?.status === 1;

export const hasAgentResourcePressure = (agent: AgentWithMetrics): boolean => {
    if (!isAgentOnline(agent)) return false;
    return [
        agent.metrics?.cpu?.usagePercent,
        agent.metrics?.memory?.usagePercent,
        agent.metrics?.disk?.usagePercent,
    ].some(value => resourceLevel(value ?? 0) === 'danger');
};

export const isAgentTrafficNearLimit = (agent: AgentWithMetrics): boolean => {
    const traffic = agent.trafficStats;
    return Boolean(traffic?.enabled && traffic.limit > 0 && traffic.used / traffic.limit >= 0.8);
};

export const resourceLevel = (value: number) => {
    // 与页面百分比的显示精度一致，避免 89.96% 显示为 90.0% 时仍为预警。
    const displayed = Number(value.toFixed(1));
    return displayed >= 90 ? 'danger' : displayed >= 75 ? 'warning' : 'normal';
};

export const matchesAgent = (agent: AgentWithMetrics, keyword: string) =>
    !keyword || [agent.name || agent.hostname, agent.os, ...(agent.tags ?? [])]
        .some(field => field?.toLowerCase().includes(keyword));

export const sortLabels = {
    name: '设备', cpu: 'CPU', memory: '内存', disk: '磁盘',
    upload: '上传', download: '下载', expireTime: '到期时间',
};

export type SortKey = keyof typeof sortLabels;
export type AgentSort = {key: SortKey; ascending: boolean};

const collator = new Intl.Collator('zh-CN', {numeric: true, sensitivity: 'base'});

export function metricValue(agent: AgentWithMetrics, key: Exclude<SortKey, 'name'>) {
    if (key === 'expireTime') return agent.expireTime && agent.expireTime > 0 ? agent.expireTime : undefined;
    if (!isAgentOnline(agent)) return undefined;
    if (key === 'upload') return agent.metrics?.network?.totalBytesSentRate;
    if (key === 'download') return agent.metrics?.network?.totalBytesRecvRate;
    return agent.metrics?.[key]?.usagePercent;
}

export function compareAgents(a: AgentWithMetrics, b: AgentWithMetrics, {key, ascending}: AgentSort) {
    const direction = ascending ? 1 : -1;
    if (key === 'name') return direction * collator.compare(a.name || a.hostname, b.name || b.hostname);
    const left = metricValue(a, key);
    const right = metricValue(b, key);
    if (left == null || right == null) return Number(left == null) - Number(right == null);
    return direction * (left - right);
}
