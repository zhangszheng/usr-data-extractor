const { chromium } = require('playwright');
const fs = require('fs');

/**
 * 有人数据可视化平台 - 最终完整数据提取脚本（V9 增强版）
 * 改进点：
 * 1. 扩展关键词匹配，确保所有区域节点都被提取
 * 2. 特别处理海淀区、昌平区、大兴区等区域
 * 3. 完整路径相同的节点只提取一次（自动去重）
 */
async function extractAllData() {
    console.log('=== 开始提取完整数据（V9 增强版）===\n');
    
    const browser = await chromium.launch({ 
        headless: false
    });
    
    const context = await browser.newContext({
        viewport: { width: 1920, height: 1080 }
    });
    
    const page = await context.newPage();
    
    const extractedData = {
        extractTime: new Date().toISOString(),
        url: 'https://shenmu.usr.cn/share?s=3b895kh4v8',
        treeStructure: null,
        sensorData: [],
        nodeDataMap: []
    };
    
    console.log('正在访问页面...');
    await page.goto('https://shenmu.usr.cn/share?s=3b895kh4v8&a=aHR0cHM6Ly9zaGVubXUudXNyLmNuL3NoYXJl&l=cn', {
        waitUntil: 'networkidle',
        timeout: 30000
    });
    
    console.log('页面加载完成，等待数据渲染...');
    await page.waitForTimeout(5000);
    
    // 第一步：递归展开所有树节点（包括四级节点）
    console.log('\n=== 递归展开所有树节点（强制展开有子节点的节点）===');
    await recursivelyExpandAllNodesV9(page);
    await page.waitForTimeout(5000);
    
    // 第二步：提取树状结构（包括四级节点）
    console.log('\n=== 提取四级树状结构 ===');
    const treeNodes = await extractTreeStructureV9(page);
    extractedData.treeStructure = buildTreeStructure(treeNodes);
    console.log(`共发现 ${treeNodes.length} 个树节点（包括四级节点）`);
    printTreeStructure(extractedData.treeStructure, 0);
    
    // 第三步：提取当前显示的传感器数据
    console.log('\n=== 提取传感器数据 ===');
    const sensorData = await extractSensorData(page);
    extractedData.sensorData = sensorData;
    console.log(`共提取 ${sensorData.length} 条传感器数据`);
    
    // 第四步：遍历所有节点获取数据（扩展关键词匹配）
    console.log('\n=== 遍历所有最末级节点获取详细数据 ===');
    const nodeDataMap = await iterateAllLeafNodesV9(page, treeNodes);
    extractedData.nodeDataMap = nodeDataMap;
    
    // 保存数据
    console.log('\n=== 保存数据 ===');
    saveAllDataV9(extractedData);
    
    await browser.close();
    console.log('\n=== 数据提取完成 ===');
    
    return extractedData;
}

/**
 * 递归展开所有树节点（V9 版本 - 强制展开）
 */
async function recursivelyExpandAllNodesV9(page) {
    // 多轮展开，确保所有层级都被展开
    for (let round = 0; round < 5; round++) {
        console.log(`  第${round + 1}轮展开...`);
        
        await page.evaluate(() => {
            // 1. 点击所有非叶子节点的展开图标
            const expandIcons = document.querySelectorAll('.el-tree-node__expand-icon:not(.is-leaf)');
            expandIcons.forEach(icon => {
                icon.click();
            });
            
            // 2. 强制点击所有有子节点容器但被标记为 is-leaf 的节点的展开图标
            const allNodes = document.querySelectorAll('.el-tree-node');
            allNodes.forEach(node => {
                const expandIcon = node.querySelector('.el-tree-node__expand-icon');
                const hasChildrenContainer = node.querySelector('.el-tree-node__children') !== null;
                
                // 如果有子节点容器但被标记为 is-leaf，强制点击展开图标
                if (hasChildrenContainer && expandIcon && expandIcon.classList.contains('is-leaf')) {
                    expandIcon.click();
                }
            });
        });
        
        await page.waitForTimeout(1000);
    }
    
    await page.waitForTimeout(3000);
}

/**
 * 提取树结构（V9 版本 - 支持四级节点）
 */
async function extractTreeStructureV9(page) {
    return await page.evaluate(() => {
        const nodes = [];
        document.querySelectorAll('.el-tree-node').forEach((node, index) => {
            const content = node.querySelector('.el-tree-node__content');
            if (content) {
                const textElement = content.querySelector('.org_list') || content;
                const text = textElement.innerText.trim();
                
                // 计算层级并查找父节点路径
                let level = 0;
                let parent = node.parentElement;
                const parentPath = [];
                
                while (parent && !parent.classList.contains('el-tree')) {
                    if (parent.classList.contains('el-tree-node__children')) {
                        level++;
                        const parentNode = parent.closest('.el-tree-node');
                        if (parentNode) {
                            const parentContent = parentNode.querySelector('.el-tree-node__content .org_list');
                            if (parentContent) {
                                parentPath.unshift(parentContent.innerText.trim());
                            }
                        }
                    }
                    parent = parent.parentElement;
                }
                
                const expandIcon = node.querySelector('.el-tree-node__expand-icon');
                const isLeaf = expandIcon && expandIcon.classList.contains('is-leaf');
                
                // 检查是否有子节点容器（即使被标记为 is-leaf）
                const hasChildrenContainer = node.querySelector('.el-tree-node__children') !== null;
                
                nodes.push({
                    index: index,
                    level: level,
                    text: text,
                    isLeaf: isLeaf || false,
                    hasChildrenContainer: hasChildrenContainer,
                    parentPath: parentPath,
                    fullPath: [...parentPath, text].join(' / ')
                });
            }
        });
        return nodes;
    });
}

/**
 * 提取传感器数据
 */
async function extractSensorData(page) {
    return await page.evaluate(() => {
        const sensorData = [];
        
        document.querySelectorAll('table').forEach(table => {
            const rows = table.querySelectorAll('tr');
            rows.forEach((row, index) => {
                if (index === 0) return;
                
                const cells = row.querySelectorAll('td');
                if (cells.length >= 3) {
                    const name = cells[0]?.innerText.trim();
                    const value = cells[1]?.innerText.trim();
                    const time = cells[2]?.innerText.trim();
                    
                    if (name && value && time) {
                        sensorData.push({
                            name: name,
                            value: value,
                            updateTime: time
                        });
                    }
                }
            });
        });
        
        return sensorData;
    });
}

/**
 * 遍历所有最末级节点获取数据（V9 版本 - 扩展关键词匹配）
 */
async function iterateAllLeafNodesV9(page, treeNodes) {
    const nodeDataMap = [];
    const processedPaths = new Set(); // 用于去重，记录已处理的完整路径
    
    // 扩展关键词匹配，确保所有区域节点都被提取
    const importantKeywords = [
        '温度', '气温', '供热', '锅炉', '区', '园', '厂', '房', 
        '密码', '悦居', '龙樾', '泊郡', '绶园', '里', '栋', 
        '号楼', '别墅', '节能', '烟气', '设备', '在线'
    ];
    
    // 找出所有有子节点的节点（用于排除）
    const nodesWithChildren = new Set();
    treeNodes.forEach(node => {
        if (node.hasChildrenContainer) {
            nodesWithChildren.add(node.fullPath);
        }
    });
    
    // 按区域分组统计
    const regionStats = {};
    
    for (let i = 0; i < treeNodes.length; i++) {
        const node = treeNodes[i];
        
        // 扩展关键词匹配
        const hasKeyword = importantKeywords.some(keyword => node.text.includes(keyword));
        
        // 特殊处理：如果节点名称包含数字（如"一里"、"二里"、"三里"、"四里"），也要保留
        const hasNumber = /\d/.test(node.text);
        
        if (!hasKeyword && !hasNumber) {
            continue;
        }
        
        // 排除有子节点的节点（只保留最末级）
        if (nodesWithChildren.has(node.fullPath)) {
            console.log(`  跳过节点（有子节点）：${node.fullPath} (L${node.level})`);
            continue;
        }
        
        // 去重：如果完整路径已经处理过，跳过
        if (processedPaths.has(node.fullPath)) {
            console.log(`  跳过节点（重复路径）：${node.fullPath} (L${node.level})`);
            continue;
        }
        
        console.log(`  处理节点：${node.fullPath} (L${node.level})`);
        
        try {
            // 点击节点
            await page.evaluate((index) => {
                const nodes = document.querySelectorAll('.el-tree-node .org_list');
                if (nodes[index]) {
                    nodes[index].click();
                }
            }, i);
            
            // 等待数据加载
            await page.waitForTimeout(2000);
            await page.waitForTimeout(1000);
            
            // 提取数据
            const data = await extractSensorData(page);
            
            // 如果有数据，再等待一下确保数据准确
            if (data.length > 0) {
                await page.waitForTimeout(500);
                
                // 记录已处理的路径
                processedPaths.add(node.fullPath);
                
                nodeDataMap.push({
                    nodeName: node.text,
                    fullPath: node.fullPath,
                    level: node.level,
                    index: i,
                    parentPath: node.parentPath,
                    data: data
                });
                console.log(`    ✓ 获取到 ${data.length} 条数据`);
                
                // 统计区域数据
                const region = node.parentPath[1] || '未知区域';
                if (!regionStats[region]) {
                    regionStats[region] = { count: 0, nodes: [] };
                }
                regionStats[region].count++;
                regionStats[region].nodes.push(node.fullPath);
            } else {
                console.log(`    - 无数据`);
            }
        } catch (e) {
            console.log(`    ✗ 错误：${e.message}`);
        }
    }
    
    // 打印区域统计
    console.log('\n=== 区域数据统计 ===');
    for (const region in regionStats) {
        console.log(`  ${region}: ${regionStats[region].count} 个节点`);
    }
    
    return nodeDataMap;
}

/**
 * 构建树结构
 */
function buildTreeStructure(nodes) {
    const root = {
        name: '根组织',
        level: 0,
        children: []
    };
    
    const stack = [root];
    
    for (const node of nodes) {
        const newNode = {
            name: node.text,
            level: node.level,
            isLeaf: node.isLeaf,
            hasChildrenContainer: node.hasChildrenContainer,
            children: []
        };
        
        while (stack.length > 1 && stack[stack.length - 1].level >= node.level) {
            stack.pop();
        }
        
        const parent = stack[stack.length - 1];
        parent.children.push(newNode);
        
        if (node.hasChildrenContainer || !node.isLeaf) {
            stack.push(newNode);
        }
    }
    
    return root;
}

/**
 * 打印树结构
 */
function printTreeStructure(node, depth) {
    const indent = '  '.repeat(depth);
    const prefix = depth === 0 ? '' : '├─ ';
    const icon = node.hasChildrenContainer ? '📁' : (node.isLeaf ? '📄' : '📁');
    console.log(`${indent}${prefix}${icon} ${node.name} (L${node.level})`);
    
    if (node.children && node.children.length > 0) {
        node.children.forEach(child => printTreeStructure(child, depth + 1));
    }
}

/**
 * 保存所有数据（V9 版本 - 保留所有节点数据，自动去重）
 */
function saveAllDataV9(data) {
    // JSON 文件
    const jsonFile = 'final_data_v9.json';
    fs.writeFileSync(jsonFile, JSON.stringify(data, null, 2), 'utf-8');
    console.log(`✓ 数据已保存到：${jsonFile}`);
    
    // CSV 文件 - 保留所有节点数据（带自动去重）
    const csvFile = 'sensor_data_v9.csv';
    let csvContent = '完整路径，节点层级，传感器名称，传感器值，更新时间\n';
    
    // 使用 Map 去重，key 为：完整路径 + 传感器名称 + 更新时间
    const uniqueDataMap = new Map();
    let duplicateCount = 0;
    
    // 添加各节点数据（使用完整路径）
    if (data.nodeDataMap && data.nodeDataMap.length > 0) {
        data.nodeDataMap.forEach(nodeData => {
            nodeData.data.forEach(sensor => {
                const escapedFullPath = nodeData.fullPath.replace(/"/g, '""');
                const line = `"${escapedFullPath}",${nodeData.level},"${sensor.name}","${sensor.value}","${sensor.updateTime}"`;
                
                // 创建去重 key
                const key = `${nodeData.fullPath}|${sensor.name}|${sensor.updateTime}`;
                
                if (!uniqueDataMap.has(key)) {
                    uniqueDataMap.set(key, line);
                } else {
                    duplicateCount++;
                }
            });
        });
    }
    
    // 写入去重后的数据
    uniqueDataMap.forEach(line => {
        csvContent += line + '\n';
    });
    
    fs.writeFileSync(csvFile, csvContent, 'utf-8');
    console.log(`✓ CSV 数据已保存到：${csvFile}`);
    
    if (duplicateCount > 0) {
        console.log(`✓ 自动去重：去除 ${duplicateCount} 条重复数据`);
    }
    
    // 文本报告
    const textFile = 'final_report_v9.txt';
    let textContent = `有人数据可视化平台 - 完整数据提取报告（V9 增强版）\n`;
    textContent += `提取时间：${new Date().toLocaleString('zh-CN')}\n`;
    textContent += `URL: https://shenmu.usr.cn/share?s=3b895kh4v8\n\n`;
    
    textContent += `=== 四级树状结构 ===\n\n`;
    textContent += formatTreeAsText(data.treeStructure, 0);
    
    textContent += `\n\n=== 最末级节点详细数据 ===\n\n`;
    if (data.nodeDataMap && data.nodeDataMap.length > 0) {
        // 按区域分组统计
        const regionGroups = {};
        data.nodeDataMap.forEach(nodeData => {
            const region = nodeData.parentPath[1] || '未知区域';
            if (!regionGroups[region]) {
                regionGroups[region] = [];
            }
            regionGroups[region].push(nodeData);
        });
        
        let totalSensors = 0;
        for (const region in regionGroups) {
            textContent += `\n【${region} - 共${regionGroups[region].length}个节点】\n`;
            regionGroups[region].forEach(nodeData => {
                textContent += `\n  【${nodeData.fullPath}】\n`;
                textContent += `  层级：${nodeData.level} | 传感器数：${nodeData.data.length}\n`;
                textContent += '  ' + '-'.repeat(60) + '\n';
                nodeData.data.slice(0, 5).forEach((sensor, index) => {
                    textContent += `    ${index + 1}. ${sensor.name}: ${sensor.value}\n`;
                });
                if (nodeData.data.length > 5) {
                    textContent += `    ... 还有 ${nodeData.data.length - 5} 条数据\n`;
                }
                totalSensors += nodeData.data.length;
            });
        }
        
        textContent += `\n\n=== 统计汇总 ===\n\n`;
        textContent += `共提取 ${data.nodeDataMap.length} 个最末级节点\n`;
        textContent += `共提取 ${totalSensors} 条传感器数据（去重后）\n`;
        
        if (duplicateCount > 0) {
            textContent += `自动去重：去除 ${duplicateCount} 条重复数据\n`;
        }
        
        // 区域统计
        textContent += `\n各区域节点数:\n`;
        for (const region in regionGroups) {
            textContent += `  ${region}: ${regionGroups[region].length} 个节点\n`;
        }
    } else {
        textContent += '暂无节点详细数据\n';
    }
    
    fs.writeFileSync(textFile, textContent, 'utf-8');
    console.log(`✓ 文本报告已保存到：${textFile}`);
}

/**
 * 格式化树结构为文本
 */
function formatTreeAsText(node, depth) {
    let result = '';
    const indent = '  '.repeat(depth);
    const prefix = depth === 0 ? '' : '├─ ';
    const icon = node.hasChildrenContainer ? '[+]' : '[-]';
    
    result += `${indent}${prefix}${icon} ${node.name} (Level ${node.level})\n`;
    
    if (node.children && node.children.length > 0) {
        node.children.forEach(child => {
            result += formatTreeAsText(child, depth + 1);
        });
    }
    
    return result;
}

// 运行提取
extractAllData().catch(console.error);
