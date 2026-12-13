import type {AgentMonitorStat, MetricSeries} from '../../types';

export function historyAgents(stats: AgentMonitorStat[], series: MetricSeries[]) {
    const names = new Map(stats.map(stat => [stat.agentId, stat.agentName]));
    for (const entry of series) {
        const id = entry.labels?.agent_id;
        if (entry.name === 'response_time' && id && !names.get(id)) names.set(id, entry.labels?.agent_name);
    }
    return Array.from(names, ([id, name]) => ({id, name: name || id.slice(0, 8)}));
}

// VictoriaMetrics 返回对齐的时间点。保留原始采样，缺失区间不补值。
export function responseSeries(series: MetricSeries[], selected: ReadonlySet<string>) {
    return series.flatMap(entry => {
        const id = entry.labels?.agent_id;
        if (entry.name !== 'response_time' || !id || !selected.has(id)) return [];
        return [{...entry, name: 'agent_' + id, data: entry.data ?? []}];
    });
}

export function historyWindow(range: string, start?: number, end?: number): [number, number] | undefined {
    if (start != null && end > start) return [start, end];
    const bounds = /^(\d+)-(\d+)$/.exec(range);
    if (bounds && Number(bounds[2]) > Number(bounds[1])) return [Number(bounds[1]), Number(bounds[2])];
}

// 至少允许三个采集周期；长时间窗口的查询步长最多按约 720 个采样区间估算。
export function gapLimit(intervalSeconds: number, windowMs: number) {
    return 3 * Math.max((intervalSeconds || 60) * 1000, windowMs / 720);
}
