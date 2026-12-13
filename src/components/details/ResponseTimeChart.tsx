import {useMemo, useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {AlertCircle} from 'lucide-react';
import {getMonitorHealth, isMonitorAvailable} from '../../domain/monitors/monitor-view-model';
import {pika} from '../../api';
import {useTrendRange} from '../../hooks/useTrendRange';
import {buildMetricChartData} from '../../domain/agents/server-chart-view-model';
import {gapLimit, historyAgents, historyWindow, responseSeries} from '../../domain/monitors/response-history';
import {cn, formatChartTime, formatDateTime} from '../../lib/utils';
import type {AgentMonitorStat, PublicMonitor} from '../../types';
import {Card, ChartPlaceholder, CustomTooltip, ErrorState, TimeRangeSelector} from '../index';

interface Props {
    monitor: PublicMonitor;
    monitorStats: AgentMonitorStat[];
    agentColors: ReadonlyMap<string, string>;
}

export function ResponseTimeChart({monitor, monitorStats, agentColors}: Props) {
    const range = useTrendRange('monitor');
    const {value, customRange} = range;
    const {start, end} = value === 'custom' ? customRange ?? {} : {};
    const {data, isLoading, isError, refetch} = useQuery({
        queryKey: ['monitorHistory', monitor.id, value, start, end],
        queryFn: () => pika.getMonitorHistory(monitor.id, {range: value, start, end}),
        refetchInterval: value === 'custom' ? false : 30000,
    });
    const agents = useMemo(() => historyAgents(monitorStats, data?.series ?? []).map((agent, i) => ({
        ...agent, color: agentColors.get(agent.id) ?? `hsl(${i * 137.5}, 65%, 48%)`,
    })), [monitorStats, data, agentColors]);
    const [search, setSearch] = useState('');
    const [selection, setSelection] = useState<Set<string> | null>(null);
    const keyword = search.trim().toLowerCase();
    const matches = agents.filter(a => a.name.toLowerCase().includes(keyword));
    const selected = useMemo(() => {
        const visible = selection && agents.filter(a => selection.has(a.id));
        return visible?.length ? visible : agents;
    }, [agents, selection]);
    const ids = useMemo(() => new Set(selected.map(a => a.id)), [selected]);
    const toggle = (id: string) => {
        const next = new Set(ids);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelection(next.size && next.size < agents.length ? next : null);
    };
    const bounds = historyWindow(data?.range, start, end);
    const span = bounds ? bounds[1] - bounds[0] : undefined;
    const maxGap = gapLimit(monitor.interval, span ?? 0);
    const series = useMemo(() => responseSeries(data?.series ?? [], ids), [data, ids]);
    const rows = useMemo(() => buildMetricChartData(
        series, [...ids].map(id => 'agent_' + id), undefined, maxGap,
    ), [series, ids, maxGap]);
    const sparse = new Set(series.filter(entry => entry.data.length === 1).map(entry => entry.name));
    const last = rows.at(-1);
    return (
        <Card title="响应时间趋势" action={<TimeRangeSelector {...range}/>}>
            {!isMonitorAvailable(monitor) && (
                <div className="mb-3 flex items-center gap-2 rounded-control bg-panel-muted p-3 text-xs text-content-secondary">
                    <AlertCircle className="size-4 shrink-0 text-warning"/>
                    <span>{getMonitorHealth(monitor) === 'down' ? '服务当前不可用' : '服务状态未知'}。仅展示历史记录，不能据此判断当前可用性。
                        {last && `所选探针最后记录于 ${formatDateTime(last.timestamp)}`}</span>
                </div>
            )}
            {agents.length > 1 && (
                <div className="mb-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                        <input type="search" value={search} onChange={e => setSearch(e.target.value)}
                               placeholder="搜索探针" aria-label="搜索探针"
                               className="w-full rounded-control border border-line bg-panel px-3 py-2 text-sm sm:w-52"/>
                        <span className="text-content-muted">已选 {ids.size} / {agents.length}</span>
                        {keyword && <button disabled={!matches.length} className="cursor-pointer text-brand disabled:opacity-50"
                            onClick={() => setSelection(new Set(matches.map(a => a.id)))}>只看匹配项</button>}
                        <button className="cursor-pointer text-brand" onClick={() => {setSelection(null); setSearch('');}}>全选</button>
                    </div>
                    <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                        {matches.map(agent => (
                            <button key={agent.id} aria-pressed={ids.has(agent.id)} onClick={() => toggle(agent.id)}
                                    className={cn('inline-flex max-w-full cursor-pointer items-center gap-2 rounded-control border px-2.5 py-1.5',
                                        ids.has(agent.id) ? 'border-brand/20 bg-brand-muted text-content' : 'border-line text-content-muted')}>
                                <span className="size-2 shrink-0 rounded-full" style={{background: ids.has(agent.id) ? agent.color : 'var(--theme-line-strong)'}}/>
                                <span className="truncate">{agent.name}</span>
                            </button>
                        ))}
                        {!matches.length && <span className="text-content-muted">没有匹配的探针</span>}
                    </div>
                </div>
            )}
            {isError ? <ErrorState className="min-h-52" message="响应时间历史数据加载失败。" onRetry={() => void refetch()}/>
                : !rows.length ? <ChartPlaceholder title={isLoading ? '正在加载历史记录' : '所选范围暂无响应记录'}
                    subtitle={isLoading ? '' : '请选择其他时间范围或探针'}/>
                : <ResponsiveContainer width="100%" height={320}>
                    <AreaChart data={rows}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-line" vertical={false}/>
                        <XAxis dataKey="timestamp" type="number" scale="time" domain={bounds ?? ['dataMin', 'dataMax']}
                               tickFormatter={v => formatChartTime(Number(v), value, span)} minTickGap={24}
                               className="text-xs text-content-secondary" stroke="currentColor" tickLine={false} axisLine={false}/>
                        <YAxis tickFormatter={v => `${v}ms`} stroke="currentColor" className="text-xs text-content-secondary"
                               tickLine={false} axisLine={false}/>
                        <Tooltip content={<CustomTooltip unit="ms"/>}/>
                        {selected.map(agent => (
                            <Area key={agent.id} dataKey={'agent_' + agent.id} name={agent.name} type="linear"
                                  stroke={agent.color} strokeWidth={2} fill={agent.color} fillOpacity={0.08}
                                  connectNulls={false} isAnimationActive={false} dot={rows.length < 40 || sparse.has('agent_' + agent.id) ? {r: 2} : false}
                                  onClick={() => setSelection(new Set([agent.id]))} style={{cursor: 'pointer'}}/>
                        ))}
                    </AreaChart>
                </ResponsiveContainer>}
        </Card>
    );
}
