/** 工作台布局：顶栏（品牌 + 身份模拟器）+ 左侧菜单 + 全局筛选 + 内容 */
import { Layout, Menu } from "antd";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { GlobalFilterBar } from "../components/GlobalFilterBar";
import { PersonaSwitch } from "../components/PersonaSwitch";
import { DrillDrawer } from "../components/DrillDrawer";
import { personaOf, useAppStore } from "../store/app";

const MENU_ITEMS = [
  {
    key: "grp-role",
    label: "角色驾驶舱",
    type: "group" as const,
    children: [
      { key: "/exec", label: "决策层大屏" },
      { key: "/office", label: "处室经营视图" },
      { key: "/project", label: "项目交付视图" },
      { key: "/me", label: "个人工作台" },
    ],
  },
  {
    key: "grp-module",
    label: "模块详情（下钻承接）",
    type: "group" as const,
    children: [
      { key: "/module/requirement", label: "需求模块" },
      { key: "/module/ai", label: "AI 编程模块" },
      { key: "/module/repo", label: "代码库模块" },
      { key: "/module/pipeline", label: "流水线模块" },
      { key: "/module/quality", label: "代码质检模块" },
      { key: "/module/testing", label: "测试模块" },
      { key: "/module/echo", label: "回音壁模块" },
      { key: "/module/monitor", label: "全链路监控" },
    ],
  },
];

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const personaKey = useAppStore((s) => s.personaKey);
  const persona = personaOf(personaKey);

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <Layout.Header className="app-header">
        <div className="app-brand">
          <span className="app-brand-mark" />
          研发效能看板
          <span className="app-brand-sub">DevData Map · 模拟演示</span>
        </div>
        <div className="app-header-right">
          <span className="app-persona-desc">
            当前身份：{persona.personName}｜{persona.description}
          </span>
          <PersonaSwitch />
        </div>
      </Layout.Header>
      <Layout>
        <Layout.Sider width={196} theme="light" className="app-sider">
          <Menu
            mode="inline"
            selectedKeys={[location.pathname]}
            items={MENU_ITEMS}
            style={{ borderInlineEnd: "none" }}
            onClick={({ key }) => navigate(key)}
          />
        </Layout.Sider>
        <Layout.Content className="app-content">
          <GlobalFilterBar />
          <div className="page">
            <Outlet />
          </div>
        </Layout.Content>
      </Layout>
      <DrillDrawer />
    </Layout>
  );
}
