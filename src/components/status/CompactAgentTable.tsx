import {useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowDown, ArrowUp, ArrowUpDown} from 'lucide-react';
import {compareAgents, isAgentOnline, metricValue, sortLabels, type AgentSort, type AgentWithMetrics, type SortKey} from '../../domain/agents/agent-view-model';
import {cn, formatSpeed} from '../../lib/utils';
import {metricStyle} from './metric-style';

const columns = Object.keys(sortLabels) as SortKey[];

function cell(agent: AgentWithMetrics, key: SortKey) {
    if (key === 'name') return (
        <Link to={`/servers/${agent.id.slice(0, 8)}`} className="block max-w-64 truncate font-semibold hover:text-brand">
            {agent.name || agent.hostname}
        </Link>
    );
    const value = metricValue(agent, key);
    if (value == null) return '—';
    if (key === 'expireTime') return new Date(value).toLocaleDateString('zh-CN');
    if (key === 'upload' || key === 'download') return formatSpeed(value);
    return <span className={metricStyle(value).text}>{value.toFixed(1)}%</span>;
}

interface CompactAgentTableProps {
    agents: AgentWithMetrics[];
    status: string;
    onStatusChange: (status: string) => void;
}

export function CompactAgentTable({agents, status, onStatusChange}: CompactAgentTableProps) {
    const [sort, setSort] = useState<AgentSort>();
    const rows = useMemo(() => sort ? [...agents].sort((a, b) => compareAgents(a, b, sort)) : agents, [agents, sort]);

    return (
        <div className="overflow-x-auto rounded-card border border-line bg-panel shadow-card">
            <table className="w-full whitespace-nowrap text-right text-sm tabular-nums text-content-secondary">
                <thead className="bg-panel-muted text-xs">
                <tr>
                    <th className="px-3 py-3 text-left">
                        <select aria-label="按在线状态筛选" className="bg-panel-muted" value={status} onChange={e => onStatusChange(e.target.value)}>
                            <option value="all">全部状态</option>
                            <option value="online">在线</option>
                            <option value="offline">离线</option>
                        </select>
                    </th>
                    {columns.map(key => {
                        const active = sort?.key === key;
                        const Icon = !active ? ArrowUpDown : sort.ascending ? ArrowUp : ArrowDown;
                        return (
                            <th key={key} className={cn('px-3', key === 'name' && 'text-left')}
                                aria-sort={active ? (sort.ascending ? 'ascending' : 'descending') : undefined}>
                                <button className={cn('inline-flex cursor-pointer items-center gap-1 hover:text-brand', active && 'text-brand')}
                                        onClick={() => setSort({key, ascending: active ? !sort.ascending : key === 'name' || key === 'expireTime'})}>
                                    {sortLabels[key]}<Icon className="size-3"/>
                                </button>
                            </th>
                        );
                    })}
                </tr>
                </thead>
                <tbody className="divide-y divide-line">
                {rows.map(agent => (
                    <tr key={agent.id} className="hover:bg-panel-hover">
                        <td className={cn('px-3 py-2 text-left text-xs', isAgentOnline(agent) ? 'text-success' : 'text-danger')}>
                            {isAgentOnline(agent) ? '在线' : '离线'}
                        </td>
                        {columns.map(key => <td key={key} className={cn('px-3 py-2', key === 'name' && 'text-left text-content')}>{cell(agent, key)}</td>)}
                    </tr>
                ))}
                {!rows.length && <tr><td colSpan={columns.length + 1} className="p-6 text-center">当前状态下没有匹配的设备</td></tr>}
                </tbody>
            </table>
        </div>
    );
}
