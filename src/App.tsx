import { ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./layout/AppLayout";
import { ExecPage } from "./pages/exec/ExecPage";
import { OfficePage } from "./pages/office/OfficePage";
import { ProjectPage } from "./pages/project/ProjectPage";
import { MePage } from "./pages/me/MePage";
import { RequirementModule } from "./pages/modules/RequirementModule";
import { AiModule } from "./pages/modules/AiModule";
import { RepoModule } from "./pages/modules/RepoModule";
import { PipelineModule } from "./pages/modules/PipelineModule";
import { QualityModule } from "./pages/modules/QualityModule";
import { TestingModule } from "./pages/modules/TestingModule";
import { EchoModule } from "./pages/modules/EchoModule";
import { MonitorModule } from "./pages/modules/MonitorModule";
import { RequirementDetail } from "./pages/details/RequirementDetail";
import { PersonDetail } from "./pages/details/PersonDetail";
import { SystemDetail } from "./pages/details/SystemDetail";

export function App() {
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{ token: { colorPrimary: "#2f6bff", borderRadius: 6, fontSize: 13 } }}
    >
      <HashRouter>
        <Routes>
          <Route path="/exec" element={<ExecPage />} />
          <Route element={<AppLayout />}>
            <Route path="/office" element={<OfficePage />} />
            <Route path="/project" element={<ProjectPage />} />
            <Route path="/me" element={<MePage />} />
            <Route path="/module/requirement" element={<RequirementModule />} />
            <Route path="/module/ai" element={<AiModule />} />
            <Route path="/module/repo" element={<RepoModule />} />
            <Route path="/module/pipeline" element={<PipelineModule />} />
            <Route path="/module/quality" element={<QualityModule />} />
            <Route path="/module/testing" element={<TestingModule />} />
            <Route path="/module/echo" element={<EchoModule />} />
            <Route path="/module/monitor" element={<MonitorModule />} />
            <Route path="/detail/requirement/:id" element={<RequirementDetail />} />
            <Route path="/detail/person/:id" element={<PersonDetail />} />
            <Route path="/detail/system/:id" element={<SystemDetail />} />
          </Route>
          <Route path="*" element={<Navigate to="/exec" replace />} />
        </Routes>
      </HashRouter>
    </ConfigProvider>
  );
}
