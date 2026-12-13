import {resourceLevel} from '../../domain/agents/agent-view-model';

const styles = {
    normal: {bar: '', text: 'text-content-secondary'},
    warning: {bar: 'bg-amber-400', text: 'text-warning'},
    danger: {bar: 'bg-danger', text: 'font-bold text-danger'},
};

export const metricStyle = (value: number, withBar = false) => {
    const level = resourceLevel(value);
    // 纯数字视图仍用文字提示预警，带进度条的视图只将进度条标黄。
    if (withBar && level === 'warning') return {bar: styles.warning.bar, text: styles.normal.text};
    return styles[level];
};
