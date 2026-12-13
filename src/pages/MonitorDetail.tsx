import {ResponseTimeChart} from '../components/details/ResponseTimeChart';
import {AgentStatsTable} from '../components/details/AgentStatsTable';
import {useMemo} from 'react';
import {useNavigate, useParams} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {ArrowLeft} from 'lucide-react';
import {PikaAPIError, pika} from '../api';
import type {AgentMonitorStat, PublicMonitor} from '../types';
import {formatDateTime} from '../lib/utils';
import {Card, CertificateBadge, EmptyState, ErrorState, LoadingSpinner, MetricItem, StatusBadge} from '../components/index';
import {getMonitorHealth, getPublicMonitorTarget, isMonitorAvailable} from '../domain/monitors/monitor-view-model';
import PublicPageContainer from '../layouts/PublicPageContainer';

/* ========================================== MonitorHero ========================================== */

interface MonitorHeroProps {
    monitor: PublicMonitor;
    onBack: () => void;
}

const MonitorHero = ({monitor, onBack}: MonitorHeroProps) => {
    const isAvailable = isMonitorAvailable(monitor);

    return (
        <Card className="p-4 sm:p-6">
            {/* 返回按钮 */}
            <button
                type="button"
                onClick={onBack}
                className="group inline-flex items-center gap-2 text-sm font-medium text-content-secondary transition hover:text-brand"
            >
                <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5"/>
                返回概览
            </button>

            {/* 监控信息 */}
            <div className="mt-3 flex flex-col gap-4 sm:gap-6 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-3">
                        <h1 className="[overflow-wrap:anywhere] text-2xl font-bold tracking-wide text-content sm:text-3xl">{monitor.name}</h1>
                        <StatusBadge status={getMonitorHealth(monitor)}/>
                    </div>
                    <p className="[overflow-wrap:anywhere] font-mono text-sm text-content-secondary">
                        {getPublicMonitorTarget(monitor)}
                    </p>
                </div>

                {/* 统计卡片 */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 w-full lg:w-auto lg:min-w-[480px]">
                    <MetricItem
                        label="监控类型"
                        value={monitor.type.toUpperCase()}
                    />
                    <MetricItem
                        label="探针数量"
                        value={monitor.agentCount}
                    />
                    <MetricItem
                        label="平均响应"
                        value={isAvailable ? `${monitor.responseTime}ms` : '—'}
                    />
                    <MetricItem
                        label="最慢响应"
                        value={isAvailable ? `${monitor.responseTimeMax}ms` : '—'}
                    />
                </div>
            </div>

            {/* 证书信息（如果存在证书数据）*/}
            {monitor.certExpiryTime > 0 && (
                <div className="mt-6 flex flex-col gap-3 border-t border-line pt-4">
                    <span className="text-xs text-content-secondary">SSL 证书:</span>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                        <CertificateBadge
                            expiryTime={monitor.certExpiryTime}
                            daysLeft={monitor.certDaysLeft}
                        />
                        <span className="text-xs text-content-muted tabular-nums break-all sm:break-normal">
                            到期时间: {formatDateTime(monitor.certExpiryTime)}
                        </span>
                    </div>
                </div>
            )}
        </Card>
    );
};

/**
 * 生成不重复的颜色
 * 使用 HSL 色轮均匀分布，支持无限数量的探针
 */
const generateColors = (count: number): string[] => {
    const colors: string[] = [];
    const hueStep = 360 / count;

    for (let i = 0; i < count; i++) {
        const hue = (i * hueStep) % 360;
        const saturation = 65 + (i % 3) * 10;
        const lightness = 45 + (i % 2) * 10;
        colors.push(`hsl(${hue}, ${saturation}%, ${lightness}%)`);
    }

    return colors;
};

/* ========================================== MonitorDetail ========================================== */

/**
 * 监控详情页面
 * 显示监控的详细信息、响应时间趋势和各探针统计
 */
const MonitorDetail = () => {
    const navigate = useNavigate();
    const {id} = useParams<{id: string}>();

    // 获取监控详情（聚合数据）
    const {data: monitorDetail, isLoading, isError, error, refetch} = useQuery<PublicMonitor>({
        queryKey: ['monitorDetail', id],
        queryFn: async () => {
            if (!id) throw new Error('Monitor ID is required');
            return pika.getMonitorStats<PublicMonitor>(id);
        },
        refetchInterval: 30000,
        enabled: !!id,
    });

    // 获取各探针的统计数据
    const {data: monitorStats = [], isError: isStatsError, refetch: refetchStats} = useQuery<AgentMonitorStat[]>({
        queryKey: ['monitorAgentStats', id],
        queryFn: async () => {
            if (!id) return [];
            return pika.getMonitorAgents<AgentMonitorStat>(id);
        },
        refetchInterval: 30000,
        enabled: !!id,
    });

    const agentColors = useMemo(() => {
        const agentIds = [...new Set(monitorStats.map(stat => stat.agentId))].sort();
        const colors = generateColors(agentIds.length);
        return new Map(agentIds.map((agentId, index) => [agentId, colors[index]]));
    }, [monitorStats]);

    if (isLoading) {
        return <LoadingSpinner/>;
    }

    if (isError) {
        if (error instanceof PikaAPIError && error.status === 404) {
            return <EmptyState message="服务监控不存在或当前不可见"/>;
        }
        return (
            <PublicPageContainer className="py-4 sm:py-6">
                <ErrorState message="服务详情接口暂时不可用。" onRetry={() => void refetch()}/>
            </PublicPageContainer>
        );
    }

    if (!monitorDetail) {
        return <EmptyState/>;
    }

    return (
        <div className="bg-page">
            <PublicPageContainer className="flex flex-col pb-10 pt-4 sm:pt-6">
                {/* 头部区域 */}
                <MonitorHero
                    monitor={monitorDetail}
                    onBack={() => navigate('/monitors')}
                />

                {/* 主内容区 */}
                <div className="mt-4 flex-1 space-y-4 sm:mt-6 sm:space-y-6">
                    {/* 响应时间趋势图表 */}
                    <ResponseTimeChart
                        key={id} monitor={monitorDetail}
                        agentColors={agentColors}
                        monitorStats={monitorStats}
                    />

                    {/* 各探针详细数据 */}
                    {isStatsError ? (
                        <ErrorState message="探针监控详情加载失败。" onRetry={() => void refetchStats()}/>
                    ) : (
                        <AgentStatsTable
                            agentColors={agentColors}
                            monitorStats={monitorStats}
                            monitorType={monitorDetail.type}
                        />
                    )}
                </div>
            </PublicPageContainer>
        </div>
    );
};

export default MonitorDetail;
