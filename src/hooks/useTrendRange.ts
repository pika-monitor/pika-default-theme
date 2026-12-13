import {useState} from 'react';
import {LIVE_RANGE, MONITOR_TIME_RANGE_OPTIONS, SERVER_TIME_RANGE_OPTIONS} from '../constants';

export function useTrendRange(scope: 'server' | 'monitor') {
    const options = scope === 'server' ? SERVER_TIME_RANGE_OPTIONS : MONITOR_TIME_RANGE_OPTIONS;
    const key = `pika.trends.${scope}`;
    const [value, setValue] = useState(() => {
        try {
            const saved = localStorage.getItem(key);
            if (saved && options.some(option => option.value === saved)) return saved;
        } catch { /* 存储不可用时使用默认时间范围 */ }
        return scope === 'server' ? LIVE_RANGE : '12h';
    });
    const [customRange, onCustomRangeApply] = useState<{start: number; end: number} | null>(null);
    const onChange = (next: string) => {
        setValue(next);
        // 固定日期只在当前页面生效，避免下次打开时误读旧数据。
        if (next === 'custom') return;
        try { localStorage.setItem(key, next); } catch { /* 仅当前页面生效 */ }
    };
    return {value, onChange, options, customRange, onCustomRangeApply, enableCustom: true};
}
