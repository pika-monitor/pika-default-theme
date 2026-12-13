import {resourceLevel} from '../../domain/agents/agent-view-model';

const styles = {
    normal: {bar: '', text: 'text-content-secondary'},
    warning: {bar: 'bg-rose-500 dark:bg-rose-400', text: 'text-rose-700 dark:text-rose-300'},
    danger: {bar: 'bg-danger', text: 'font-bold text-danger'},
};

export const metricStyle = (value: number) => styles[resourceLevel(value)];
