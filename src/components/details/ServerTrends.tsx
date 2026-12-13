import {memo, type ReactNode, useEffect, useMemo, useRef, useState} from 'react';
import {Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Activity, ChevronDown, ChevronUp, Cpu, HardDrive, MemoryStick, Network, RotateCcw, Thermometer, Zap} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
import type {MetricsResponse} from '../../types';
import {INTERFACE_COLORS, LIVE_RANGE, LIVE_WINDOW_MS, LIVE_MONITOR_WINDOW_MS, METRIC_INTERVALS, TEMPERATURE_COLORS} from '../../constants';
import {cn, formatChartTime} from '../../lib/utils';
import {useTrendMetricsQuery, useLiveMetricsQuery, useIsMobile, useNetworkInterfacesQuery} from '../../hooks';
import {ChartPlaceholder, CustomTooltip} from '../index';
import {buildMetricChartData, getGpuSeries, getMonitorSeries, buildMonitorChartData, reconcileMonitorSelection, getTemperatureSeries} from '../../domain/agents/server-chart-view-model';

/* ========================================== 共享工具 ========================================== */

const toMB = (bytes: number) => Number((bytes / 1024 / 1024).toFixed(2));

/* ========================================== ChartContainer ========================================== */

interface ChartContainerProps {
    title: string;
    icon: LucideIcon;
    children: ReactNode;
    action?: ReactNode;
    status?: ReactNode;
}

const ChartContainer = ({title, icon: Icon, children, action, status}: ChartContainerProps) => {
    return (
        <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex shrink-0 items-center gap-2 text-sm font-semibold text-content-secondary">
          <span className="flex h-8 w-8 items-center justify-center rounded-control bg-brand-muted text-brand">
            <Icon className="h-4 w-4"/>
          </span>
                    {title}
                </h3>
                <div className="flex flex-wrap items-center justify-end gap-3">{status}{action}</div>
            </div>
            {children}
        </section>
    );
};

const ChartQueryError = ({title, icon}: {title: string; icon: LucideIcon}) => (
    <ChartContainer title={title} icon={icon}>
        <ChartPlaceholder title="数据加载失败" subtitle="无法获取该指标，请稍后重试"/>
    </ChartContainer>
);

const TrendStatus = ({data, failed, isLive, now, intervalMs = 2000}: {data?: MetricsResponse; failed: boolean; isLive?: boolean; now?: number; intervalMs?: number}) => {
    if (failed) return <span className="text-xs text-warning">刷新失败，保留上次数据</span>;
    if (!isLive) return data?.failedSeries?.length ? <span className="text-xs text-warning">部分系列加载失败</span> : null;
    const timestamp = data?.latestSampleAt;
    const stale = !!timestamp && (now ?? Date.now()) - timestamp > Math.max(intervalMs * 3, 10000);
    return <span className={cn('text-xs tabular-nums', failed || stale || data?.historyError ? 'text-warning' : 'text-content-muted')}>
        {failed ? '刷新失败，保留上次数据' : data?.historyError ? data.historyError : timestamp ? `${stale ? '数据延迟 · ' : ''}最新采样 ${formatChartTime(timestamp, LIVE_RANGE)}` : '暂无采样'}
    </span>;
};

const trendDomain = (isLive: boolean | undefined, now: number | undefined, data: MetricsResponse | undefined, windowMs = LIVE_WINDOW_MS): [number | string, number | string] => {
    const end = now ?? data?.end ?? Date.now();
    return isLive ? [end - windowMs, end] : ['dataMin', 'dataMax'];
};

const trendTicks = (isLive: boolean | undefined, now: number | undefined, data: MetricsResponse | undefined, windowMs = LIVE_WINDOW_MS): number[] | undefined => {
    if (!isLive) return undefined;
    const end = now ?? data?.end ?? Date.now();
    const step = windowMs === LIVE_MONITOR_WINDOW_MS ? 180000 : 60000;
    const ticks: number[] = [];
    for (let tick = Math.ceil((end - windowMs) / step) * step; tick <= end; tick += step) ticks.push(tick);
    return ticks;
};

/* ========================================== CpuChart ========================================== */

interface ChartPropsBase {
    agentId: string;
    timeRange: string;
    start?: number;
    end?: number;
    isLive?: boolean;
    now?: number;
    liveEnabled?: boolean;
}

interface CpuChartProps extends ChartPropsBase {
}

const CpuChart = ({agentId, timeRange, start, end, isLive, now, liveEnabled}: CpuChartProps) => {
    const rangeMs = start !== undefined && end !== undefined ? end - start : undefined;
    // 数据查询
    const {data: metricsResponse, isLoading, isError} = useTrendMetricsQuery({
        agentId,
        type: 'cpu',
        timeRange,
        liveEnabled,
        start,
        end,
    });

    // 完整时序窗口
    const chartData = useMemo(() => buildMetricChartData(
        metricsResponse?.series ?? [], ['usage'], undefined, isLive ? 6000 : Infinity,
    ), [metricsResponse, isLive]);

    // 渲染
    if (isLoading) {
        return (
            <ChartContainer title="CPU 使用率" icon={Cpu} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now}/>}>
                <ChartPlaceholder/>
            </ChartContainer>
        );
    }

    if (isError && !metricsResponse) return <ChartQueryError title="CPU 使用率" icon={Cpu}/>;

    return (
        <ChartContainer title="CPU 使用率" icon={Cpu} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now}/>}>
            {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={chartData}>
                        <defs>
                            <linearGradient id="cpuAreaGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--theme-chart-1)" stopOpacity={0.4}/>
                                <stop offset="95%" stopColor="var(--theme-chart-1)" stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid stroke="currentColor" strokeDasharray="4 4" className="stroke-line"/>
                        <XAxis
                            dataKey="timestamp"
                            type="number"
                            scale="time"
                            domain={trendDomain(isLive, now, metricsResponse)} ticks={trendTicks(isLive, now, metricsResponse)}
                            allowDataOverflow
                            tickFormatter={(value) => formatChartTime(Number(value), timeRange, rangeMs)}
                            stroke="currentColor"
                            minTickGap={24}
                            textAnchor="middle"
                            className="text-xs text-content-secondary tabular-nums"
                        />
                        <YAxis
                            domain={[0, 100]}
                            stroke="currentColor"
                            className="stroke-content-muted text-xs"
                            tickFormatter={(value) => `${value}%`}
                        />
                        <Tooltip content={<CustomTooltip unit="%" timeFormat={isLive ? 'HH:mm:ss' : undefined}/>}/>
                        <Area
                            type={isLive ? "linear" : "monotone"}
                            dataKey="usage"
                            name="CPU 使用率"
                            stroke="var(--theme-chart-1)"
                            strokeWidth={2}
                            fill="url(#cpuAreaGradient)"
                            activeDot={{r: 3}}
                            connectNulls={!isLive}
                            isAnimationActive={!isLive}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            ) : (
                <ChartPlaceholder/>
            )}
        </ChartContainer>
    );
};

/* ========================================== MemoryChart ========================================== */

const MemoryChart = ({agentId, timeRange, start, end, isLive, now, liveEnabled}: ChartPropsBase) => {
    const rangeMs = start !== undefined && end !== undefined ? end - start : undefined;
    // 数据查询
    const {data: metricsResponse, isLoading, isError} = useTrendMetricsQuery({
        agentId,
        type: 'memory',
        timeRange,
        liveEnabled,
        start,
        end,
    });

    // 完整时序窗口
    const chartData = useMemo(() => buildMetricChartData(
        metricsResponse?.series ?? [], ['usage'], undefined, isLive ? 15000 : Infinity,
    ), [metricsResponse, isLive]);

    // 渲染
    if (isLoading) {
        return (
            <ChartContainer title="内存使用率" icon={MemoryStick} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now} intervalMs={METRIC_INTERVALS.memory}/>}>
                <ChartPlaceholder/>
            </ChartContainer>
        );
    }

    if (isError && !metricsResponse) return <ChartQueryError title="内存使用率" icon={MemoryStick}/>;

    return (
        <ChartContainer title="内存使用率" icon={MemoryStick} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now} intervalMs={METRIC_INTERVALS.memory}/>}>
            {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={chartData}>
                        <defs>
                            <linearGradient id="memoryAreaGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--theme-chart-2)" stopOpacity={0.4}/>
                                <stop offset="95%" stopColor="var(--theme-chart-2)" stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid stroke="currentColor" strokeDasharray="4 4" className="stroke-line"/>
                        <XAxis
                            dataKey="timestamp"
                            type="number"
                            scale="time"
                            domain={trendDomain(isLive, now, metricsResponse)} ticks={trendTicks(isLive, now, metricsResponse)}
                            allowDataOverflow
                            tickFormatter={(value) => formatChartTime(Number(value), timeRange, rangeMs)}
                            stroke="currentColor"
                            minTickGap={24}
                            textAnchor="middle"
                            className="text-xs text-content-secondary tabular-nums"
                        />
                        <YAxis
                            domain={[0, 100]}
                            stroke="currentColor"
                            className="stroke-content-muted text-xs"
                            tickFormatter={(value) => `${value}%`}
                        />
                        <Tooltip content={<CustomTooltip unit="%" timeFormat={isLive ? 'HH:mm:ss' : undefined}/>}/>
                        <Area
                            type={isLive ? "linear" : "monotone"}
                            dataKey="usage"
                            name="内存使用率"
                            stroke="var(--theme-chart-2)"
                            strokeWidth={2}
                            fill="url(#memoryAreaGradient)"
                            activeDot={{r: 3}}
                            connectNulls={!isLive}
                            isAnimationActive={!isLive}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            ) : (
                <ChartPlaceholder/>
            )}
        </ChartContainer>
    );
};

/* ========================================== DiskIOChart ========================================== */

const DiskIOChart = ({agentId, timeRange, start, end, isLive, now, liveEnabled}: ChartPropsBase) => {
    const rangeMs = start !== undefined && end !== undefined ? end - start : undefined;
    // 数据查询
    const {data: metricsResponse, isLoading, isError} = useTrendMetricsQuery({
        agentId,
        type: 'disk_io',
        timeRange,
        liveEnabled,
        start,
        end,
    });

    // 完整时序窗口
    const chartData = useMemo(() => buildMetricChartData(
        metricsResponse?.series ?? [], ['read', 'write'], toMB, isLive ? 6000 : Infinity,
    ), [metricsResponse, isLive]);

    // 渲染
    if (isLoading) {
        return (
            <ChartContainer title="磁盘 I/O (MB/s)" icon={HardDrive} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now}/>}>
                <ChartPlaceholder/>
            </ChartContainer>
        );
    }

    if (isError && !metricsResponse) return <ChartQueryError title="磁盘 I/O (MB/s)" icon={HardDrive}/>;

    return (
        <ChartContainer title="磁盘 I/O (MB/s)" icon={HardDrive} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now}/>}>
            {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                    <AreaChart data={chartData}>
                        <defs>
                            <linearGradient id="colorDiskRead" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--theme-chart-1)" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="var(--theme-chart-1)" stopOpacity={0}/>
                            </linearGradient>
                            <linearGradient id="colorDiskWrite" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--theme-chart-2)" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="var(--theme-chart-2)" stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid stroke="currentColor" strokeDasharray="4 4" className="stroke-line"/>
                        <XAxis
                            dataKey="timestamp"
                            type="number"
                            scale="time"
                            domain={trendDomain(isLive, now, metricsResponse)} ticks={trendTicks(isLive, now, metricsResponse)}
                            allowDataOverflow
                            tickFormatter={(value) => formatChartTime(Number(value), timeRange, rangeMs)}
                            stroke="currentColor"
                            minTickGap={24}
                            textAnchor="middle"
                            className="text-xs text-content-secondary tabular-nums"
                            height={45}
                        />
                        <YAxis
                            width={72}
                            stroke="currentColor"
                            className="stroke-content-muted text-xs"
                            tickFormatter={(value) => `${value} MB`}
                        />
                        <Tooltip content={<CustomTooltip unit=" MB" timeFormat={isLive ? 'HH:mm:ss' : undefined}/>}/>
                        <Legend/>
                        <Area
                            type={isLive ? "linear" : "monotone"}
                            dataKey="read"
                            name="读取"
                            stroke="var(--theme-chart-1)"
                            strokeWidth={2}
                            fill="url(#colorDiskRead)"
                            activeDot={{r: 3}}
                            connectNulls={!isLive}
                            isAnimationActive={!isLive}
                        />
                        <Area
                            type={isLive ? "linear" : "monotone"}
                            dataKey="write"
                            name="写入"
                            stroke="var(--theme-chart-2)"
                            strokeWidth={2}
                            fill="url(#colorDiskWrite)"
                            activeDot={{r: 3}}
                            connectNulls={!isLive}
                            isAnimationActive={!isLive}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            ) : (
                <ChartPlaceholder subtitle="暂无磁盘 I/O 采集数据"/>
            )}
        </ChartContainer>
    );
};

/* ========================================== NetworkChart ========================================== */

const NetworkChart = ({agentId, timeRange, start, end, isLive, now, liveEnabled}: ChartPropsBase) => {
    const [selectedInterface, setSelectedInterface] = useState<string>('all');
    const rangeMs = start !== undefined && end !== undefined ? end - start : undefined;

    // 查询网卡列表
    const {data: interfacesData} = useNetworkInterfacesQuery(agentId, !isLive);
    const liveBatch = useLiveMetricsQuery(agentId, !!isLive, liveEnabled);
    const availableInterfaces = useMemo(() => isLive
        ? [...new Set((liveBatch.data?.series.network ?? []).map(series => series.labels?.interface).filter((name): name is string => !!name))].sort()
        : interfacesData?.interfaces ?? [], [isLive, liveBatch.data, interfacesData]);

    // 当网卡列表变化时，验证选中的网卡
    useEffect(() => {
        if (selectedInterface !== 'all' && (isLive ? liveBatch.data : interfacesData)) {
            if (!availableInterfaces.includes(selectedInterface)) {
                setSelectedInterface('all');
            }
        }
    }, [availableInterfaces, selectedInterface, isLive, liveBatch.data, interfacesData]);

    // 查询网络数据
    const {data: metricsResponse, isLoading, isError} = useTrendMetricsQuery({
        agentId,
        type: 'network',
        timeRange,
        liveEnabled,
        start,
        end,
        interfaceName: selectedInterface !== 'all' ? selectedInterface : undefined,
    });

    // 完整时序窗口
    const chartData = useMemo(() => buildMetricChartData(
        metricsResponse?.series ?? [], ['upload', 'download'], toMB, isLive ? 6000 : Infinity,
    ), [metricsResponse, isLive]);

    // 网卡选择器
    const interfaceSelector = availableInterfaces.length > 0 && (
        <select
            aria-label="网络接口"
            value={selectedInterface}
            onChange={(e) => setSelectedInterface(e.target.value)}
            className="rounded-control border border-line bg-panel-muted px-3 py-1.5 text-sm text-content-secondary hover:border-line-strong focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        >
            <option value="all">全部网卡</option>
            {availableInterfaces.map((iface) => (
                <option key={iface} value={iface}>
                    {iface}
                </option>
            ))}
        </select>
    );

    // 渲染
    if (isLoading) {
        return (
            <ChartContainer title="网络流量（MB/s）" icon={Network} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now}/>} action={interfaceSelector}>
                <ChartPlaceholder/>
            </ChartContainer>
        );
    }

    if (isError && !metricsResponse) return <ChartQueryError title="网络流量 (MB/s)" icon={Network}/>;

    return (
        <ChartContainer title="网络流量（MB/s）" icon={Network} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now}/>} action={interfaceSelector}>
            {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                    <AreaChart data={chartData}>
                        <defs>
                            <linearGradient id="color-upload" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={INTERFACE_COLORS[0].upload} stopOpacity={0.3}/>
                                <stop offset="95%" stopColor={INTERFACE_COLORS[0].upload} stopOpacity={0}/>
                            </linearGradient>
                            <linearGradient id="color-download" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={INTERFACE_COLORS[0].download} stopOpacity={0.3}/>
                                <stop offset="95%" stopColor={INTERFACE_COLORS[0].download} stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid stroke="currentColor" strokeDasharray="4 4" className="stroke-line"/>
                        <XAxis
                            dataKey="timestamp"
                            type="number"
                            scale="time"
                            domain={trendDomain(isLive, now, metricsResponse)} ticks={trendTicks(isLive, now, metricsResponse)}
                            allowDataOverflow
                            tickFormatter={(value) => formatChartTime(Number(value), timeRange, rangeMs)}
                            stroke="currentColor"
                            minTickGap={24}
                            textAnchor="middle"
                            className="text-xs text-content-secondary tabular-nums"
                            height={45}
                        />
                        <YAxis
                            width={72}
                            stroke="currentColor"
                            className="stroke-content-muted text-xs"
                            tickFormatter={(value) => `${value} MB`}
                        />
                        <Tooltip content={<CustomTooltip unit=" MB/s" timeFormat={isLive ? 'HH:mm:ss' : undefined}/>}/>
                        <Legend/>
                        <Area
                            type={isLive ? "linear" : "monotone"}
                            dataKey="upload"
                            name="上行"
                            stroke={INTERFACE_COLORS[0].upload}
                            strokeWidth={2}
                            fill="url(#color-upload)"
                            activeDot={{r: 3}}
                            connectNulls={!isLive}
                            isAnimationActive={!isLive}
                        />
                        <Area
                            type={isLive ? "linear" : "monotone"}
                            dataKey="download"
                            name="下行"
                            stroke={INTERFACE_COLORS[0].download}
                            strokeWidth={2}
                            fill="url(#color-download)"
                            activeDot={{r: 3}}
                            connectNulls={!isLive}
                            isAnimationActive={!isLive}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            ) : (
                <ChartPlaceholder subtitle="稍后再次尝试刷新网络流量"/>
            )}
        </ChartContainer>
    );
};

/* ========================================== NetworkConnectionChart ========================================== */

const NetworkConnectionChart = ({agentId, timeRange, start, end, isLive, now, liveEnabled}: ChartPropsBase) => {
    const rangeMs = start !== undefined && end !== undefined ? end - start : undefined;
    const {data: metricsResponse, isLoading, isError} = useTrendMetricsQuery({
        agentId,
        type: 'network_connection',
        timeRange,
        liveEnabled,
        start,
        end,
    });

    // 完整时序窗口
    const chartData = useMemo(() => buildMetricChartData(
        metricsResponse?.series ?? [], ['established', 'time_wait', 'close_wait', 'listen'],
        value => Number(value.toFixed(0)), isLive ? 30000 : Infinity,
    ), [metricsResponse, isLive]);

    // 渲染
    if (isLoading) {
        return (
            <ChartContainer title="网络连接统计" icon={Network} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now} intervalMs={METRIC_INTERVALS.network_connection}/>}>
                <ChartPlaceholder/>
            </ChartContainer>
        );
    }

    if (isError && !metricsResponse) return <ChartQueryError title="网络连接统计" icon={Network}/>;

    return (
        <ChartContainer title="网络连接统计" icon={Network} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now} intervalMs={METRIC_INTERVALS.network_connection}/>}>
            {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                    <LineChart data={chartData}>
                        <CartesianGrid stroke="currentColor" strokeDasharray="4 4" className="stroke-line"/>
                        <XAxis
                            dataKey="timestamp"
                            type="number"
                            scale="time"
                            domain={trendDomain(isLive, now, metricsResponse)} ticks={trendTicks(isLive, now, metricsResponse)}
                            allowDataOverflow
                            tickFormatter={(value) => formatChartTime(Number(value), timeRange, rangeMs)}
                            stroke="currentColor"
                            minTickGap={24}
                            textAnchor="middle"
                            className="text-xs text-content-secondary tabular-nums"
                            height={45}
                        />
                        <YAxis
                            stroke="currentColor"
                            className="stroke-content-muted text-xs"
                        />
                        <Tooltip content={<CustomTooltip unit="" timeFormat={isLive ? 'HH:mm:ss' : undefined}/>}/>
                        <Legend/>
                        <Line
                            type={isLive ? "linear" : "monotone"}
                            dataKey="established"
                            name="ESTABLISHED"
                            stroke="var(--theme-chart-2)"
                            strokeWidth={2}
                            dot={false}
                            activeDot={{r: 3}}
                            connectNulls={!isLive}
                            isAnimationActive={!isLive}
                        />
                        <Line
                            type={isLive ? "linear" : "monotone"}
                            dataKey="time_wait"
                            name="TIME_WAIT"
                            stroke="var(--theme-warning)"
                            strokeWidth={2}
                            dot={false}
                            activeDot={{r: 3}}
                            connectNulls={!isLive}
                            isAnimationActive={!isLive}
                        />
                        <Line
                            type={isLive ? "linear" : "monotone"}
                            dataKey="close_wait"
                            name="CLOSE_WAIT"
                            stroke="var(--theme-danger)"
                            strokeWidth={2}
                            dot={false}
                            activeDot={{r: 3}}
                            connectNulls={!isLive}
                            isAnimationActive={!isLive}
                        />
                        <Line
                            type={isLive ? "linear" : "monotone"}
                            dataKey="listen"
                            name="LISTEN"
                            stroke="var(--theme-chart-1)"
                            strokeWidth={2}
                            dot={false}
                            activeDot={{r: 3}}
                            connectNulls={!isLive}
                            isAnimationActive={!isLive}
                        />
                    </LineChart>
                </ResponsiveContainer>
            ) : (
                <ChartPlaceholder subtitle="暂无网络连接统计数据"/>
            )}
        </ChartContainer>
    );
};

/* ========================================== GpuChart ========================================== */

const GpuChartImpl = ({agentId, timeRange, start, end, isLive, now, liveEnabled}: ChartPropsBase) => {
    const {data: metricsResponse, isLoading, isError} = useTrendMetricsQuery({agentId, type: 'gpu', timeRange, start, end, liveEnabled});
    const curves = useMemo(() => getGpuSeries(metricsResponse?.series ?? []), [metricsResponse]);
    const chartData = useMemo(() => buildMonitorChartData(curves, new Set(curves.map(curve => curve.key)), isLive ? METRIC_INTERVALS.gpu * 3 : Infinity), [curves, isLive]);
    if (isLoading) return <ChartContainer title="GPU 使用率与温度" icon={Zap}><ChartPlaceholder/></ChartContainer>;
    if (isError && !metricsResponse) return <ChartQueryError title="GPU 使用率与温度" icon={Zap}/>;
    if (!curves.length) return <p className="text-sm text-content-muted">所选时间范围暂无 GPU 数据</p>;
    return <ChartContainer title="GPU 使用率与温度" icon={Zap} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now} intervalMs={METRIC_INTERVALS.gpu}/>}>
        <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="4 4" className="stroke-line"/>
                <XAxis stroke="currentColor" dataKey="timestamp" type="number" scale="time" domain={trendDomain(isLive, now, metricsResponse)} ticks={trendTicks(isLive, now, metricsResponse)} allowDataOverflow tickFormatter={value => formatChartTime(Number(value), timeRange, start !== undefined && end !== undefined ? end-start : undefined)} minTickGap={24} className="text-xs text-content-secondary"/>
                <YAxis stroke="currentColor" yAxisId="utilization" domain={[0,100]} tickFormatter={value => `${value}%`} className="text-xs text-content-secondary"/>
                <YAxis stroke="currentColor" yAxisId="temperature" orientation="right" tickFormatter={value => `${value}°C`} className="text-xs text-content-secondary"/>
                <Tooltip content={<CustomTooltip unit="" timeFormat={isLive ? 'HH:mm:ss' : undefined}/>}/>
                <Legend/>
                {curves.map((curve, index) => <Line key={curve.key} yAxisId={curve.metricType} dataKey={curve.key} name={curve.name} type="linear" stroke={INTERFACE_COLORS[index % INTERFACE_COLORS.length].download} dot={curve.points.length === 1} activeDot={{r:3}} connectNulls={false} isAnimationActive={!isLive}/>)}
            </LineChart>
        </ResponsiveContainer>
    </ChartContainer>;
};
const GpuChart = memo(GpuChartImpl);

const TemperatureChartImpl = ({agentId, timeRange, start, end, isLive, now, liveEnabled}: ChartPropsBase) => {
    const [selectedSensor, setSelectedSensor] = useState('all');
    const {data: metricsResponse, isLoading, isError} = useTrendMetricsQuery({agentId, type:'temperature', timeRange, start, end, liveEnabled});
    const curves = useMemo(() => getTemperatureSeries(metricsResponse?.series ?? []), [metricsResponse]);
    const visible = useMemo(() => curves.filter(curve => selectedSensor === 'all' || curve.key === selectedSensor), [curves, selectedSensor]);
    const chartData = useMemo(() => buildMonitorChartData(visible, new Set(visible.map(curve => curve.key)), Infinity, !!isLive), [visible, isLive]);
    useEffect(() => { if (curves.length && selectedSensor !== 'all' && !curves.some(curve => curve.key === selectedSensor)) setSelectedSensor('all'); }, [curves, selectedSensor]);
    if (isLoading) return <ChartContainer title="系统温度" icon={Thermometer}><ChartPlaceholder/></ChartContainer>;
    if (isError && !metricsResponse) return <ChartQueryError title="系统温度" icon={Thermometer}/>;
    if (!curves.length) return <p className="text-sm text-content-muted">所选时间范围暂无温度数据</p>;
    return <ChartContainer title="系统温度" icon={Thermometer} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now} intervalMs={METRIC_INTERVALS.temperature}/>} action={
        <select aria-label="温度指标" value={selectedSensor} onChange={event => setSelectedSensor(event.target.value)} className="rounded-control border border-line bg-panel px-3 py-1.5 text-xs text-content-secondary">
            <option value="all">全部温度</option>{curves.map(curve => <option key={curve.key} value={curve.key}>{curve.name}</option>)}
        </select>
    }>
        <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="4 4" className="stroke-line"/>
                <XAxis stroke="currentColor" dataKey="timestamp" type="number" scale="time" domain={trendDomain(isLive, now, metricsResponse)} ticks={trendTicks(isLive, now, metricsResponse)} allowDataOverflow tickFormatter={value => formatChartTime(Number(value), timeRange, start !== undefined && end !== undefined ? end-start : undefined)} minTickGap={24} className="text-xs text-content-secondary"/>
                <YAxis stroke="currentColor" tickFormatter={value => `${value}°C`} className="text-xs text-content-secondary"/>
                <Tooltip content={<CustomTooltip unit="°C" timeFormat={isLive ? 'HH:mm:ss' : undefined}/>}/><Legend/>
                {visible.map((curve,index) => <Line key={curve.key} dataKey={curve.key} name={curve.name} type="linear" stroke={TEMPERATURE_COLORS[curve.name] ?? INTERFACE_COLORS[index % INTERFACE_COLORS.length].download} dot={curve.points.length === 1} activeDot={{r:3}} connectNulls={false} isAnimationActive={!isLive}/>)}
            </LineChart>
        </ResponsiveContainer>
    </ChartContainer>;
};
const TemperatureChart = memo(TemperatureChartImpl);

const MonitorChartImpl = ({agentId, timeRange, start, end, isLive, now, liveEnabled}: ChartPropsBase) => {
    const isMobile = useIsMobile();
    const [legendCollapsed, setLegendCollapsed] = useState(true);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const previousKeys = useRef<Set<string>>(new Set());
    const {data: metricsResponse, isLoading, isError} = useTrendMetricsQuery({agentId, type:'monitor', timeRange, start, end, liveEnabled});
    const curves = useMemo(() => getMonitorSeries(metricsResponse?.series ?? []), [metricsResponse]);
    useEffect(() => {
        const keys = new Set(curves.map(curve => curve.key));
        const previous = previousKeys.current;
        setSelected(current => reconcileMonitorSelection(previous, keys, current));
        previousKeys.current = keys;
    }, [curves]);
    const chartData = useMemo(() => buildMonitorChartData(curves, selected, Infinity, !!isLive), [curves, selected, isLive]);
    const toggle = (key: string) => setSelected(current => {
        if (current.size === curves.length) return new Set([key]);
        const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next;
    });
    if (isLoading) return <ChartContainer title="监控响应时间" icon={Activity}><ChartPlaceholder/></ChartContainer>;
    if (isError && !metricsResponse) return <ChartQueryError title="监控响应时间" icon={Activity}/>;
    if (!curves.length) return <p className="text-sm text-content-muted">所选时间范围暂无服务响应数据</p>;
    return <ChartContainer title="监控响应时间" icon={Activity} status={<TrendStatus data={metricsResponse} failed={isError} isLive={isLive} now={now} intervalMs={Math.max(...curves.map(curve => curve.intervalMs ?? 60000))}/>}
        action={selected.size < curves.length ? <button type="button" aria-label="恢复显示全部监控项" onClick={() => setSelected(new Set(curves.map(curve => curve.key)))} className="rounded-control p-1.5 text-content-muted hover:text-brand"><RotateCcw size={16}/></button> : undefined}>
        <ResponsiveContainer width="100%" height={250}>
            <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="4 4" className="stroke-line"/>
                <XAxis stroke="currentColor" dataKey="timestamp" type="number" scale="time" domain={trendDomain(isLive, now, metricsResponse, LIVE_MONITOR_WINDOW_MS)} ticks={trendTicks(isLive, now, metricsResponse, LIVE_MONITOR_WINDOW_MS)} allowDataOverflow tickFormatter={value => formatChartTime(Number(value), timeRange, start !== undefined && end !== undefined ? end-start : undefined)} minTickGap={24} className="text-xs text-content-secondary"/>
                <YAxis stroke="currentColor" tickFormatter={value => `${value}ms`} className="text-xs text-content-secondary"/>
                <Tooltip content={<CustomTooltip unit="ms" timeFormat={isLive ? 'HH:mm:ss' : undefined}/>}/>
                {curves.filter(curve => selected.has(curve.key)).map(curve => <Line key={curve.key} dataKey={curve.key} name={curve.name} type="linear" stroke={INTERFACE_COLORS[curves.indexOf(curve) % INTERFACE_COLORS.length].download} dot={{r:2}} activeDot={{r:3}} connectNulls={false} isAnimationActive={!isLive}/>)}
            </LineChart>
        </ResponsiveContainer>
        {isMobile && <button type="button" onClick={() => setLegendCollapsed(value => !value)} aria-expanded={!legendCollapsed} className="flex w-full items-center justify-center gap-2 py-2 text-xs text-content-secondary">{legendCollapsed ? '显示图例' : '收起图例'}{legendCollapsed ? <ChevronDown size={16}/> : <ChevronUp size={16}/>}</button>}
        {(!isMobile || !legendCollapsed) && <div className="flex flex-wrap justify-center gap-4 pt-4">
            {curves.map((curve,index) => <button type="button" key={curve.key} aria-pressed={selected.has(curve.key)} onClick={() => toggle(curve.key)} className="flex items-center gap-2 rounded-control px-1 py-0.5 text-xs" style={{opacity:selected.has(curve.key) ? 1 : .4, color:INTERFACE_COLORS[index % INTERFACE_COLORS.length].download}}><span className="h-0.5 w-6 bg-current"/>{curve.name}</button>)}
        </div>}
    </ChartContainer>;
};
const MonitorChart = memo(MonitorChartImpl);


const groups = {
    core: {label: 'CPU 与内存', charts: [CpuChart, MemoryChart]},
    io: {label: '网络与磁盘 I/O', charts: [NetworkChart, DiskIOChart]},
    connections: {label: '网络连接', charts: [NetworkConnectionChart]},
    hardware: {label: 'GPU 与温度', charts: [GpuChart, TemperatureChart]},
    services: {label: '服务响应', charts: [MonitorChart]},
};

function TrendGroup({group, metrics}: {group: keyof typeof groups; metrics: ChartPropsBase}) {
    const [expanded, setExpanded] = useState(group === 'core' || group === 'io');
    const {label, charts} = groups[group];
    return (
        <section className="border-b border-line pb-2 last:border-none">
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
                    className="flex w-full cursor-pointer items-center justify-between py-3 text-sm font-semibold text-content-secondary hover:text-brand">
                {label}
                <ChevronDown aria-hidden className={cn('size-4 transition-transform', expanded && 'rotate-180')}/>
            </button>
            {expanded && (
                <div className={cn('grid min-w-0 gap-4 pb-2', (group === 'core' || group === 'io') && 'lg:grid-cols-2')}>
                    {charts.map((Chart, index) => <Chart key={index} {...metrics}/>)}
                </div>
            )}
        </section>
    );
}

export function ServerTrends(metrics: ChartPropsBase) {
    return (Object.keys(groups) as (keyof typeof groups)[]).map(group =>
        <TrendGroup key={group} group={group} metrics={metrics}/>
    );
}
