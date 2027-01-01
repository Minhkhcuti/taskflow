package com.taskflow.export;

import com.taskflow.admin.AdminService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.io.*;
import java.sql.Timestamp;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.zip.*;
import static com.taskflow.export.ExportFormats.*;

@Service
public class AdminExportService {
    private final AdminService admin;
    public AdminExportService(AdminService admin){this.admin=admin;}
    private record Columns(String[] labels,String[] keys){}
    private static final Map<String,Columns> COLUMNS=Map.of(
        "users",new Columns(
            new String[]{"ID","Họ tên","Email","Quyền hệ thống","Hoạt động","Ngày tạo (UTC+7)","Workspace tham gia","Phiên hiệu lực"},
            new String[]{"id","fullName","email","systemRole","enabled","createdAt","memberships","sessions"}),
        "workspaces",new Columns(
            new String[]{"ID","Tên workspace","Trạng thái","Người tạo","Ngày tạo (UTC+7)","Thành viên","Dự án"},
            new String[]{"id","name","status","createdBy","createdAt","members","projects"}),
        "projects",new Columns(
            new String[]{"ID","Tên dự án","Workspace","Trạng thái","Ngày tạo (UTC+7)","Tổng công việc","Hoàn thành"},
            new String[]{"id","name","workspaceName","status","createdAt","tasks","completedTasks"}),
        "audit",new Columns(
            new String[]{"ID","Thời gian (UTC+7)","Người thực hiện","Đối tượng","Hành động","Trước","Sau","Lý do"},
            new String[]{"id","createdAt","actor","target","action","previousValue","newValue","reason"}),
        "overview",new Columns(
            new String[]{"Tổng tài khoản","Hoạt động","Quản trị viên","Mới trong 7 ngày","Workspace","Workspace hoạt động","Dự án","Công việc","Đã hoàn thành","Phiên hiệu lực"},
            new String[]{"users","enabledUsers","admins","newUsers","workspaces","activeWorkspaces","projects","tasks","completedTasks","activeSessions"}),
        "analytics",new Columns(
            new String[]{"Ngày (UTC+7)","Tài khoản mới","Workspace mới","Dự án mới","Công việc mới"},
            new String[]{"date","users","workspaces","projects","tasks"}),
        "health",new Columns(
            new String[]{"Backend","Database","Phiên bản schema","Kiểm tra lúc (UTC+7)"},
            new String[]{"backend","database","schemaVersion","checkedAt"})
    );
    private static final DateTimeFormatter VN=DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
    private static String cell(Object value){
        if(value==null)return "";
        if(value instanceof Timestamp timestamp)return VN.format(timestamp.toInstant());
        if(value instanceof OffsetDateTime time)return VN.format(time.toInstant());
        if(value instanceof Instant instant)return VN.format(instant);
        return value.toString();
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ,timeout=60)
    public ExportService.Download download(long actor,String kind,String format,String q,String filter,int days){
        Columns cols=COLUMNS.get(kind);
        if(cols==null)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        if(!Set.of("csv","xlsx").contains(format))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid export filters");
        ExportService.acquire();
        try{
            // Every source performs a current enabled-System-Admin check,
            // then reuses the same projection as the administration screens.
            List<Map<String,Object>> data=switch(kind){
                case "overview" -> List.of(admin.overview(actor));
                case "analytics" -> admin.analytics(actor,days);
                case "health" -> {
                    var row=new HashMap<>(admin.health(actor));row.put("checkedAt",Instant.now());yield List.of(row);
                }
                default -> admin.exportList(actor,kind,q,filter).items();
            };
            var bytes=new ByteArrayOutputStream();var budget=new ExportService.Budget();
            boolean excel="xlsx".equals(format);
            try(ZipOutputStream zip=excel?new ZipOutputStream(bytes):null){
                OutputStream out=excel?zip:bytes;
                if(excel){workbook(zip);zip.putNextEntry(new ZipEntry("xl/worksheets/sheet1.xml"));budget.write(out,SHEET_START);}
                else budget.write(out,"\uFEFF");
                budget.write(out,excel?sheetRow(1,cols.labels()):csvRow(cols.labels()));
                int n=1;
                for(var row:data){
                    String[] values=Arrays.stream(cols.keys()).map(key->cell(row.get(key))).toArray(String[]::new);
                    n++;budget.write(out,excel?sheetRow(n,values):csvRow(values));
                }
                if(excel){budget.write(out,"</sheetData><autoFilter ref=\"A1:"+column(cols.keys().length)+n+"\"/></worksheet>");zip.closeEntry();zip.finish();}
            }
            return new ExportService.Download("taskflow-admin-"+kind+"."+format,
                excel?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"text/csv; charset=UTF-8",bytes.toByteArray());
        }catch(IOException e){throw new UncheckedIOException(e);}finally{ExportService.release();}
    }
}
