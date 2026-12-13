import {AlertCircle, Clock, MapPin} from 'lucide-react';
import type {AgentMonitorStat} from '../../types';
import {formatDateTime, formatTime} from '../../lib/utils';
import {Card, CertificateBadge, StatusBadge} from '../index';

/* ========================================== AgentStatsTable ========================================== */

interface AgentStatsTableProps {
    monitorStats: AgentMonitorStat[];
    agentColors: ReadonlyMap<string, string>;
    monitorType: string;
}

export const AgentStatsTable = ({monitorStats, monitorType, agentColors}: AgentStatsTableProps) => {
    if (monitorStats.length === 0) {
        return (
            <div className="text-center py-12 text-content-secondary">
                <p className="text-sm">暂无探针数据</p>
            </div>
        );
    }

    return (
        <Card title="探针监控详情">
            {/* 移动端卡片布局 */}
            <div className="block lg:hidden space-y-3">
                {monitorStats.map((stat) => {
                    const color = agentColors.get(stat.agentId);
                    return (
                        <div
                            key={stat.agentId}
                            className="space-y-3 rounded-card border border-line bg-panel-muted p-4"
                        >
                            {/* 探针名称和状态 */}
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                    <span
                                        className="inline-block h-2 w-2 rounded-full flex-shrink-0"
                                        style={{backgroundColor: color}}
                                    />
                                    <MapPin className="h-3.5 w-3.5 text-content-secondary flex-shrink-0"/>
                                    <span className="tabular-nums text-sm text-content truncate">
                                        {stat.agentName || stat.agentId.substring(0, 8)}
                                    </span>
                                </div>
                                <StatusBadge status={stat.status}/>
                            </div>

                            {/* 响应时间和最后检测 */}
                            <div className="flex items-center justify-between gap-4 text-sm">
                                <div className="flex items-center gap-2">
                                    <Clock className="h-4 w-4 text-content-secondary"/>
                                    <span className="font-semibold text-content tabular-nums">
                                        {stat.status === 'up' ? formatTime(stat.responseTime) : '—'}
                                    </span>
                                </div>
                                <span className="text-xs text-content-secondary tabular-nums">
                                    {formatDateTime(stat.checkedAt)}
                                </span>
                            </div>

                            {/* 证书信息 */}
                            {monitorType === 'https' && stat.certExpiryTime && (
                                <div className="pt-2 border-t border-line">
                                    <div className="flex items-center gap-2">
                                        <span
                                            className="text-xs text-content-secondary">证书:</span>
                                        <CertificateBadge
                                            expiryTime={stat.certExpiryTime}
                                            daysLeft={stat.certDaysLeft}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* 错误信息 */}
                            {stat.status === 'down' && stat.message && (
                                <div className="pt-2 border-t border-line">
                                    <div className="flex items-start gap-2">
                                        <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-danger"/>
                                        <span className="break-words tabular-nums text-xs text-danger">
                                            {stat.message}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* 桌面端表格布局 */}
            <div className="hidden lg:block overflow-x-auto -mx-6 px-6">
                <table className="min-w-full">
                    <thead>
                    <tr className="border-b border-line">
                        <th className="px-4 py-3 text-left text-xs font-semibold text-content-secondary">
                            探针名称
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-content-secondary">
                            状态
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-content-secondary">
                            响应时间
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-content-secondary">
                            最后检测
                        </th>
                        {monitorType === 'https' && (
                            <th className="hidden px-4 py-3 text-left text-xs font-semibold text-content-secondary xl:table-cell">
                                证书信息
                            </th>
                        )}
                        <th className="hidden px-4 py-3 text-left text-xs font-semibold text-content-secondary xl:table-cell">
                            错误信息
                        </th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                    {monitorStats.map((stat) => {
                        const color = agentColors.get(stat.agentId);
                        return (
                            <tr key={stat.agentId}
                                className="transition-colors hover:bg-panel-hover">
                                <td className="px-4 py-4">
                                    <div className="flex items-center gap-3">
                                            <span
                                                className="inline-block h-2 w-2 rounded-full flex-shrink-0"
                                                style={{backgroundColor: color}}
                                            />
                                        <div className="flex items-center gap-2">
                                            <MapPin className="h-3.5 w-3.5 text-content-secondary"/>
                                            <span className="tabular-nums text-sm text-content">
                                                    {stat.agentName || stat.agentId.substring(0, 8)}
                                                </span>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-4 py-4">
                                    <StatusBadge status={stat.status}/>
                                </td>
                                <td className="px-4 py-4">
                                    <div className="flex items-center gap-2">
                                        <Clock className="h-4 w-4 text-content-secondary"/>
                                        <span
                                            className="text-sm font-semibold text-content tabular-nums">
                                                {stat.status === 'up' ? formatTime(stat.responseTime) : '—'}
                                            </span>
                                    </div>
                                </td>
                                <td className="px-4 py-4 text-sm text-content-secondary tabular-nums">
                                    {formatDateTime(stat.checkedAt)}
                                </td>
                                {monitorType === 'https' && (
                                    <td className="px-4 py-4 hidden xl:table-cell">
                                        {stat.certExpiryTime ? (
                                            <CertificateBadge
                                                expiryTime={stat.certExpiryTime}
                                                daysLeft={stat.certDaysLeft}
                                            />
                                        ) : (
                                            <span className="text-xs text-content-secondary">-</span>
                                        )}
                                    </td>
                                )}
                                <td className="px-4 py-4 hidden xl:table-cell">
                                    {stat.status === 'down' && stat.message ? (
                                        <div className="flex items-start gap-2 max-w-xs">
                                            <AlertCircle
                                                className="mt-0.5 h-4 w-4 flex-shrink-0 text-danger"/>
                                            <span
                                                className="line-clamp-2 break-words tabular-nums text-xs text-danger">
                                                    {stat.message}
                                                </span>
                                        </div>
                                    ) : (
                                        <span className="text-xs text-content-secondary">-</span>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                    </tbody>
                </table>
            </div>
        </Card>
    );
};
