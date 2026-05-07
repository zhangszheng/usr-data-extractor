const fs = require('fs');
const path = require('path');

/**
 * CSV 数据分析汇总脚本
 * 功能：
 * 1. 读取 CSV 文件
 * 2. 按区域汇总数据
 * 3. 按节点类型分类
 * 4. 统计有效数据和无效数据
 * 5. 生成汇总报告
 */

/**
 * 解析 CSV 行
 */
function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        const code = char.charCodeAt(0);
        
        if (char === '"') {
            if (inQuotes && line[i + 1] === '"') {
                // 转义引号
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if ((code === 0x002C || code === 0xFF0C) && !inQuotes) {  // 半角或全角逗号
            result.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    
    result.push(current.trim());
    return result;
}

/**
 * 读取 CSV 文件
 */
function readCSV(filePath) {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n').filter(line => line.trim() && !line.startsWith(','));
    
    if (lines.length < 2) {
        return [];
    }
    
    // 第一行是表头，手动分割（处理全角逗号）
    const headers = [];
    let current = '';
    for (let i = 0; i < lines[0].length; i++) {
        const char = lines[0][i];
        const code = char.charCodeAt(0);
        if (code === 0xFF0C) {  // 全角逗号
            headers.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    headers.push(current.trim());
    
    const data = [];
    
    for (let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i]);
        
        // 跳过空行或只有逗号的行
        if (values.length < 2 || !values[0] || values[0].trim() === '') {
            continue;
        }
        
        const row = {};
        
        // 将解析后的值映射到表头
        headers.forEach((header, index) => {
            row[header] = values[index] || '';
        });
        
        data.push(row);
    }
    
    return data;
}

function analyzeCSVData(csvFilePath) {
    console.log('=== 开始分析 CSV 数据 ===\n');
    
    const results = readCSV(csvFilePath);
    console.log(`共读取 ${results.length} 条数据\n`);
    
    // 1. 按区域分组统计
    const regionStats = analyzeByRegion(results);
    
    // 2. 按节点类型分析
    const nodeTypeStats = analyzeByNodeType(results);
    
    // 3. 分析有效/无效数据
    const validityStats = analyzeDataValidity(results);
    
    // 4. 分析传感器类型
    const sensorTypeStats = analyzeSensorTypes(results);
    
    // 5. 数据最丰富的节点
    const topNodes = findTopNodes(results);
    
    // 6. 生成汇总报告 - 只生成 Markdown 格式报告
    generateMarkdownReport(regionStats, nodeTypeStats, validityStats, sensorTypeStats, topNodes, results);
}

/**
 * 按区域分组统计
 */
function analyzeByRegion(data) {
    const stats = {};
    
    data.forEach((row, index) => {
        const fullPath = row['完整路径'];
        
        // 跳过重复数据分类
        if (fullPath && (fullPath.includes('根组织 / 全北京温度曲线') || 
            fullPath.includes('根组织 / 朝阳区 / 北苑供热厂') ||
            fullPath.includes('根组织 / 海淀区 / 小营供热厂') ||
            fullPath.includes('根组织 / 畅悦居 / 畅悦居'))) {
            return;
        }
        
        if (!fullPath) {
            console.log(`警告：第 ${index + 1} 行缺少完整路径`);
            return;
        }
        
        const parts = fullPath.split('/');
        
        // 提取区域信息（第二级）
        let region = '未知区域';
        if (parts.length >= 2) {
            region = parts[1].trim();
        }
        
        if (!stats[region]) {
            stats[region] = {
                count: 0,
                nodes: new Set(),
                sensors: new Set()
            };
        }
        
        stats[region].count++;
        stats[region].nodes.add(fullPath);
        stats[region].sensors.add(row['传感器名称']);
    });
    
    // 转换为普通对象以便序列化
    const serializedStats = {};
    for (const region in stats) {
        serializedStats[region] = {
            count: stats[region].count,
            nodeCount: stats[region].nodes.size,
            sensorCount: stats[region].sensors.size,
            nodes: Array.from(stats[region].nodes).sort(),
            sensors: Array.from(stats[region].sensors).sort()
        };
    }
    
    return serializedStats;
}

/**
 * 按节点类型分析
 */
function analyzeByNodeType(data) {
    const stats = {
        residential: { count: 0, nodes: new Set() }, // 住宅小区
        plant: { count: 0, nodes: new Set() },       // 供热厂
        outdoor: { count: 0, nodes: new Set() },     // 室外温度
        equipment: { count: 0, nodes: new Set() },   // 设备集
        energySaving: { count: 0, nodes: new Set() }, // 节能器
        other: { count: 0, nodes: new Set() }        // 其他
    };
    
    data.forEach((row, index) => {
        const fullPath = row['完整路径'];
        
        // 跳过重复数据分类
        if (fullPath && (fullPath.includes('根组织 / 全北京温度曲线') || 
            fullPath.includes('根组织 / 朝阳区 / 北苑供热厂') ||
            fullPath.includes('根组织 / 海淀区 / 小营供热厂') ||
            fullPath.includes('根组织 / 畅悦居 / 畅悦居'))) {
            return;
        }
        
        if (!fullPath) {
            return;
        }
        
        const parts = fullPath.split('/');
        
        // 根据路径判断节点类型
        const nodeType = parts[parts.length - 1].trim();
        const parentType = parts[parts.length - 2] ? parts[parts.length - 2].trim() : '';
        
        if (parentType.includes('供热厂')) {
            stats.plant.count++;
            stats.plant.nodes.add(fullPath);
        } else if (nodeType.includes('室外温度')) {
            stats.outdoor.count++;
            stats.outdoor.nodes.add(fullPath);
        } else if (parentType.includes('设备集')) {
            stats.equipment.count++;
            stats.equipment.nodes.add(fullPath);
        } else if (parentType.includes('节能')) {
            stats.energySaving.count++;
            stats.energySaving.nodes.add(fullPath);
        } else if (nodeType.match(/(园 | 里 | 村 | 小区 | 栋 | 号楼 | 别墅)/)) {
            stats.residential.count++;
            stats.residential.nodes.add(fullPath);
        } else {
            stats.other.count++;
            stats.other.nodes.add(fullPath);
        }
    });
    
    // 序列化
    const serializedStats = {};
    for (const key in stats) {
        serializedStats[key] = {
            count: stats[key].count,
            nodeCount: stats[key].nodes.size,
            nodes: Array.from(stats[key].nodes).sort()
        };
    }
    
    return serializedStats;
}

/**
 * 分析数据有效性
 */
function analyzeDataValidity(data) {
    const stats = {
        valid: { count: 0, items: [] },
        invalid: { count: 0, items: [] },
        empty: { count: 0, items: [] }
    };
    
    data.forEach((row, index) => {
        const fullPath = row['完整路径'];
        const value = row['传感器值'];
        const sensorName = row['传感器名称'];
        
        // 跳过重复数据分类
        if (fullPath && (fullPath.includes('根组织 / 全北京温度曲线') || 
            fullPath.includes('根组织 / 朝阳区 / 北苑供热厂') ||
            fullPath.includes('根组织 / 海淀区 / 小营供热厂') ||
            fullPath.includes('根组织 / 畅悦居 / 畅悦居'))) {
            return;
        }
        
        // 判断数据是否有效
        if (value === '- -' || value === '' || value === null) {
            stats.empty.count++;
            stats.empty.items.push(row);
        } else if (!sensorName) {
            // 没有传感器名称，跳过
            return;
        } else if (sensorName === 'AI02' || sensorName === 'DI01' || 
                   sensorName.includes('昨日最高') || sensorName.includes('昨日最低') || 
                   sensorName.includes('昨日度日')) {
            stats.invalid.count++;
            stats.invalid.items.push(row);
        } else {
            stats.valid.count++;
            stats.valid.items.push(row);
        }
    });
    
    return stats;
}

/**
 * 分析传感器类型分布
 */
function analyzeSensorTypes(data) {
    const stats = {};
    
    data.forEach(row => {
        const sensorName = row['传感器名称'];
        const fullPath = row['完整路径'];
        
        // 跳过重复数据分类
        if (fullPath && (fullPath.includes('根组织 / 全北京温度曲线') || 
            fullPath.includes('根组织 / 朝阳区 / 北苑供热厂') ||
            fullPath.includes('根组织 / 海淀区 / 小营供热厂') ||
            fullPath.includes('根组织 / 畅悦居 / 畅悦居'))) {
            return;
        }
        
        if (!stats[sensorName]) {
            stats[sensorName] = {
                count: 0,
                nodes: new Set()
            };
        }
        
        stats[sensorName].count++;
        stats[sensorName].nodes.add(fullPath);
    });
    
    // 序列化并按数量排序
    const serializedStats = [];
    for (const sensor in stats) {
        serializedStats.push({
            name: sensor,
            count: stats[sensor].count,
            nodeCount: stats[sensor].nodes.size
        });
    }
    
    serializedStats.sort((a, b) => b.count - a.count);
    
    return serializedStats;
}

/**
 * 找出数据最丰富的节点
 */
function findTopNodes(data, topN = 20) {
    const nodeDataCount = {};
    
    data.forEach(row => {
        const fullPath = row['完整路径'];
        
        // 跳过重复数据分类
        if (fullPath && (fullPath.includes('根组织 / 全北京温度曲线') || 
            fullPath.includes('根组织 / 朝阳区 / 北苑供热厂') ||
            fullPath.includes('根组织 / 海淀区 / 小营供热厂') ||
            fullPath.includes('根组织 / 畅悦居 / 畅悦居'))) {
            return;
        }
        
        if (!nodeDataCount[fullPath]) {
            nodeDataCount[fullPath] = {
                count: 0,
                sensors: [],
                values: []  // 保存传感器数值
            };
        }
        
        nodeDataCount[fullPath].count++;
        nodeDataCount[fullPath].sensors.push(row['传感器名称']);
        if (row['传感器值'] !== '- -' && row['传感器值'] !== '' && row['传感器值'] !== null) {
            nodeDataCount[fullPath].values.push({
                sensor: row['传感器名称'],
                value: row['传感器值']
            });
        }
    });
    
    // 转换为数组并排序
    const nodeArray = Object.entries(nodeDataCount).map(([path, info]) => ({
        path,
        count: info.count,
        sensors: info.sensors,
        values: info.values
    }));
    
    nodeArray.sort((a, b) => b.count - a.count);
    
    return nodeArray.slice(0, topN);
}

/**
 * 生成 Markdown 格式报告
 */
function generateMarkdownReport(regionStats, nodeTypeStats, validityStats, sensorTypeStats, topNodes, allData) {
    const inputFilePath = process.argv[2] || 'sensor_data_v9.csv';
    const baseName = path.basename(inputFilePath, '.csv');
    const fileTimestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const mdFilePath = path.join(path.dirname(inputFilePath), `${baseName}_analysis_${fileTimestamp}.md`);
    
    const lines = [];
    const displayTimestamp = new Date().toLocaleString('zh-CN');
    
    // 标题
    lines.push('# 有人数据可视化平台 - CSV 数据分析汇总报告');
    lines.push('');
    lines.push(`**生成时间**: ${displayTimestamp}`);
    lines.push('');
    
    // 1. 总体统计
    lines.push('## 📊 总体统计');
    lines.push('');
    lines.push('| 指标 | 数值 | 百分比 |');
    lines.push('|------|------|--------|');
    lines.push(`| 总数据条数 | ${allData.length} | 100% |`);
    lines.push(`| 有效数据 | ${validityStats.valid.count} | ${(validityStats.valid.count / allData.length * 100).toFixed(2)}% |`);
    lines.push(`| 无效数据（AI02/DI01/昨日数据） | ${validityStats.invalid.count} | ${(validityStats.invalid.count / allData.length * 100).toFixed(2)}% |`);
    lines.push(`| 空值数据 | ${validityStats.empty.count} | ${(validityStats.empty.count / allData.length * 100).toFixed(2)}% |`);
    lines.push('');
    
    // 2. 区域分布
    lines.push('## 🗺️ 区域分布统计');
    lines.push('');
    lines.push('| 区域 | 数据条数 | 节点数量 | 传感器种类 |');
    lines.push('|------|----------|----------|------------|');
    const sortedRegions = Object.entries(regionStats).sort((a, b) => b[1].count - a[1].count);
    for (const [region, stats] of sortedRegions) {
        lines.push(`| ${region} | ${stats.count} | ${stats.nodeCount} | ${stats.sensorCount} |`);
    }
    lines.push('');
    
    // 3. 节点类型分布
    lines.push('## 🏷️ 节点类型分布');
    lines.push('');
    lines.push('| 节点类型 | 数据条数 | 节点数量 |');
    lines.push('|----------|----------|----------|');
    const typeNames = {
        residential: '住宅小区',
        plant: '供热厂',
        outdoor: '室外温度',
        equipment: '设备集',
        energySaving: '节能器',
        other: '其他'
    };
    for (const [key, stats] of Object.entries(nodeTypeStats)) {
        lines.push(`| ${typeNames[key]} | ${stats.count} | ${stats.nodeCount} |`);
    }
    lines.push('');
    
    // 4. 传感器类型分布
    lines.push('## 🔍 传感器类型分布 TOP20');
    lines.push('');
    lines.push('| 排名 | 传感器名称 | 使用次数 | 覆盖节点数 |');
    lines.push('|------|------------|----------|------------|');
    sensorTypeStats.slice(0, 20).forEach((sensor, index) => {
        lines.push(`| ${index + 1} | ${sensor.name} | ${sensor.count} | ${sensor.nodeCount} |`);
    });
    lines.push('');
    
    // 5. 数据最丰富的节点
    lines.push('## 📈 数据最丰富的节点 TOP20');
    lines.push('');
    topNodes.forEach((node, index) => {
        lines.push(`### ${index + 1}. ${node.path}`);
        lines.push('');
        lines.push(`**数据条数**: ${node.count}`);
        lines.push('');
        lines.push('**传感器列表**:');
        lines.push('');
        const sensorList = node.sensors.slice(0, 15).join('、');
        lines.push(`${sensorList}${node.sensors.length > 15 ? '...' : ''}`);
        lines.push('');
        
        if (node.values.length > 0) {
            lines.push('**完整传感器数值**:');
            lines.push('');
            lines.push('| 传感器 | 数值 |');
            lines.push('|--------|------|');
            // 显示所有数值，不再限制为 5 个
            node.values.forEach(v => {
                lines.push(`| ${v.sensor} | ${v.value} |`);
            });
            lines.push('');
        }
    });
    
    // 6. 空值数据详情
    if (validityStats.empty.count > 0) {
        lines.push('## ⚠️ 空值数据详情');
        lines.push('');
        lines.push(`共有 **${validityStats.empty.count}** 条空值数据：`);
        lines.push('');
        lines.push('| # | 完整路径 | 传感器名称 |');
        lines.push('|---|----------|------------|');
        validityStats.empty.items.slice(0, 20).forEach((item, index) => {
            lines.push(`| ${index + 1} | ${item['完整路径']} | ${item['传感器名称']} |`);
        });
        if (validityStats.empty.count > 20) {
            lines.push(`| ... | 还有 ${validityStats.empty.count - 20} 条数据 | ... |`);
        }
        lines.push('');
    }
    
    // 7. 数据分析建议
    lines.push('## 💡 数据分析建议');
    lines.push('');
    lines.push('| 建议项 | 说明 |');
    lines.push('|--------|------|');
    
    if (validityStats.empty.count > allData.length * 0.1) {
        lines.push(`| ⚠️ 空值数据 | 空值数据占比超过 10%，建议检查相关节点的设备状态 |`);
    }
    
    const lowDataRegions = sortedRegions.filter(([_, stats]) => stats.count < 50);
    if (lowDataRegions.length > 0) {
        lowDataRegions.forEach(([region, stats]) => {
            lines.push(`| ⚠️ ${region} | 数据较少，仅 ${stats.count} 条 |`);
        });
    }
    
    if (validityStats.invalid.count > allData.length * 0.05) {
        lines.push(`| ℹ️ 无效传感器 | 建议优化传感器配置，减少 AI02/DI01 等无效数据 |`);
    }
    
    lines.push('');
    lines.push('---');
    lines.push('');
    lines.push(`*报告生成时间：${displayTimestamp}*`);
    
    // 写入文件
    fs.writeFileSync(mdFilePath, lines.join('\n'), 'utf8');
    console.log(`✓ Markdown 分析报告已保存到：${mdFilePath}`);
}

// 主函数
const csvFilePath = process.argv[2] || 'sensor_data_v9.csv';

if (!fs.existsSync(csvFilePath)) {
    console.error(`错误：文件 "${csvFilePath}" 不存在`);
    process.exit(1);
}

try {
    analyzeCSVData(csvFilePath);
} catch (err) {
    console.error('分析过程中发生错误:', err);
    process.exit(1);
}
