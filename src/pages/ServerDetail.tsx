import {useTrendRange} from '../hooks/useTrendRange';
import {ServerTrends} from '../components/details/ServerTrends';
import {ServerHero, SystemInfoSection, ResourceSnapshot, NetworkAddressSection, NetworkConnectionSection, GpuMonitorSection, TemperatureMonitorSection} from '../components/details/ServerOverview';
import {useEffect, useState} from 'react';
import {useNavigate, useParams} from 'react-router-dom';
import {ChevronDown} from 'lucide-react';
import {PikaAPIError} from '../api';
import {LIVE_RANGE, POLLING_INTERVALS} from '../constants';
import {useAgentQuery, useLatestMetricsQuery, useLiveMetricsQuery} from '../hooks';
import {Card, EmptyState, ErrorState, LoadingSpinner, TimeRangeSelector} from '../components/index';
import {isAgentOnline} from '../domain/agents/agent-view-model';
import PublicPageContainer from '../layouts/PublicPageContainer';

/* ========================================== ServerDetail ========================================== */

/**
 * 服务器详情页面
 * 显示服务器的详细信息、最新指标和历史趋势图表
 */
const ServerDetail = () => {
    const {id} = useParams<{ id: string }>();
    const navigate = useNavigate();
    const range = useTrendRange('server');
    const {value: timeRange, customRange} = range;
    const isLive = timeRange === LIVE_RANGE;
    const [clock, setClock] = useState(Date.now);
    useEffect(() => {
        if (!isLive) return;
        const timer = window.setInterval(() => setClock(Date.now()), 2000);
        return () => window.clearInterval(timer);
    }, [isLive]);
    const customStart = timeRange === 'custom' ? customRange?.start : undefined;
    const customEnd = timeRange === 'custom' ? customRange?.end : undefined;

    // 查询基础数据（用于页面头部和系统信息）
    const {data: agentResponse, isLoading, isError, error, refetch} = useAgentQuery(id);
    const isOnline = isAgentOnline(agentResponse);
    const liveQuery = useLiveMetricsQuery(id ?? '', isLive, isOnline);
    const windowEnd = liveQuery.data ? liveQuery.data.generatedAt + Math.max(0, clock - liveQuery.dataUpdatedAt) : clock;
    const {
        data: latestMetricsResponse,
        isError: isLatestMetricsError,
        refetch: refetchLatestMetrics,
    } = useLatestMetricsQuery(id, POLLING_INTERVALS.latestMetrics, isOnline);

    const agent = agentResponse;
    const latestMetrics = isOnline ? latestMetricsResponse || null : null;

    const deviceIpInterfaces = (latestMetrics?.networkInterfaces || [])
        .map((netInterface) => ({
            name: netInterface.interface,
            addrs: Array.from(new Set((netInterface.addrs || []).map((addr) => addr.trim()).filter(Boolean))),
        }))
        .filter((netInterface) => netInterface.addrs.length > 0);

    if (isLoading) {
        return <LoadingSpinner/>;
    }

    if (isError) {
        if (error instanceof PikaAPIError && error.status === 404) {
            return <EmptyState message="设备不存在或当前不可见"/>;
        }
        return (
            <PublicPageContainer className="py-4 sm:py-6">
                <ErrorState message="设备详情接口暂时不可用。" onRetry={() => void refetch()}/>
            </PublicPageContainer>
        );
    }

    if (!agent) {
        return <EmptyState/>;
    }

    return (
        <div className="bg-page">
            <PublicPageContainer className="flex flex-col pb-10 pt-4 sm:pt-6">
                {/* 头部区域 */}
                <ServerHero
                    agent={agent}
                    latestMetrics={latestMetrics}
                    onBack={() => navigate('/')}
                />

                {/* 主内容区 */}
                <div className="mt-4 flex-1 space-y-4 sm:mt-6 sm:space-y-6">
                    {isOnline && isLatestMetricsError && (
                        <ErrorState className="min-h-[180px]" message="设备当前在线，但最新指标加载失败。" onRetry={() => void refetchLatestMetrics()}/>
                    )}
                    {latestMetrics && <ResourceSnapshot agent={agent} latestMetrics={latestMetrics}/>}

                    <Card title="历史趋势" action={<TimeRangeSelector {...range}/>}>
                        <ServerTrends agentId={id!} timeRange={timeRange} start={customStart} end={customEnd}
                                      isLive={isLive} now={windowEnd} liveEnabled={isOnline}/>
                    </Card>

                    <details className="group rounded-card border border-line bg-panel shadow-card">
                        <summary className="flex cursor-pointer items-center justify-between gap-2 p-4 text-base font-semibold">
                            设备资料
                            <span className="ml-auto text-xs font-normal text-content-muted">网络地址、运行环境与状态</span>
                            <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180"/>
                        </summary>
                        <div className="space-y-4 border-t border-line bg-panel-muted p-3">
                            {/* 网络地址信息 */}
                            {(agent.ipv4 || agent.ipv6 || deviceIpInterfaces?.length > 0) && (
                                <NetworkAddressSection
                                    ipv4={agent.ipv4}
                                    ipv6={agent.ipv6}
                                    deviceIpInterfaces={deviceIpInterfaces}
                                />
                            )}

                            {/* 系统信息 */}
                            <SystemInfoSection agent={agent} latestMetrics={latestMetrics}/>
                        </div>
                    </details>

                    {/* 网络连接统计 */}
                    <NetworkConnectionSection latestMetrics={latestMetrics}/>

                    {/* GPU 监控 */}
                    <GpuMonitorSection latestMetrics={latestMetrics}/>

                    {/* 温度监控 */}
                    <TemperatureMonitorSection latestMetrics={latestMetrics}/>
                </div>
            </PublicPageContainer>
        </div>
    );
};

export default ServerDetail;
