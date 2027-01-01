package com.taskflow.document;

import org.w3c.dom.*;
import org.xml.sax.InputSource;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Canonical restricted XHTML: no URLs, external resources, events or arbitrary CSS. */
public final class DocumentMarkup {
    private DocumentMarkup() {}
    private static final Set<String> TAGS = Set.of("p","div","br","h1","h2","h3","ul","ol","li","strong","b","em","i","u","s","strike","sup","sub","blockquote","pre","span","table","tbody","thead","tfoot","tr","td","th");
    private static final Set<String> COLORS = Set.of("#172536","#334155","#64748b","#0e7490","#0f766e","#b45309","#b91c1c","#7c3aed","#000000","#ffffff");
    public static String clean(String raw) {
        if(raw==null||bytes(raw)>262144) throw new IllegalArgumentException("Invalid document content");
        try {
            var factory=DocumentBuilderFactory.newInstance();
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING,true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl",true);
            factory.setFeature("http://xml.org/sax/features/external-general-entities",false);
            factory.setFeature("http://xml.org/sax/features/external-parameter-entities",false);
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD,"");
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA,"");
            factory.setXIncludeAware(false);
            factory.setExpandEntityReferences(false);
            var builder=factory.newDocumentBuilder();
            builder.setErrorHandler(new org.xml.sax.helpers.DefaultHandler());
            var root=builder.parse(new InputSource(new StringReader("<root>"+raw+"</root>"))).getDocumentElement();
            StringBuilder out=new StringBuilder();
            int[] count={0};
            for(Node n=root.getFirstChild();n!=null;n=n.getNextSibling()) append(n,out,0,count);
            String result=out.length()==0?"<p><br/></p>":out.toString();
            if(bytes(result)>262144) throw new IllegalArgumentException();
            return result;
        }catch(Exception e){throw new IllegalArgumentException("Invalid document content");}
    }
    private static int bytes(String s){return s.getBytes(StandardCharsets.UTF_8).length;}
    private static void append(Node n,StringBuilder out,int depth,int[] count){
        if(depth>40||++count[0]>20000)throw new IllegalArgumentException();
        if(n.getNodeType()==Node.TEXT_NODE||n.getNodeType()==Node.CDATA_SECTION_NODE){out.append(escape(n.getNodeValue()));return;}
        if(n.getNodeType()!=Node.ELEMENT_NODE)throw new IllegalArgumentException();
        Element e=(Element)n;
        String tag=e.getTagName();
        if(!TAGS.contains(tag))throw new IllegalArgumentException();
        String style=style(e.getAttribute("style"));
        out.append('<').append(tag);
        if(!style.isEmpty())out.append(" style=\"").append(style).append('"');
        if(tag.equals("br")){if(e.hasChildNodes())throw new IllegalArgumentException();out.append("/>");return;}
        out.append('>');
        for(Node c=e.getFirstChild();c!=null;c=c.getNextSibling())append(c,out,depth+1,count);
        out.append("</").append(tag).append('>');
    }
    private static String style(String s){
        StringJoiner result=new StringJoiner(";");
        for(String part:s.split(";")){
            String[] kv=part.split(":",2);
            if(kv.length!=2)continue;
            String k=kv[0].trim().toLowerCase(Locale.ROOT),v=kv[1].trim().toLowerCase(Locale.ROOT);
            boolean ok=switch(k){
                case "text-align" -> Set.of("left","center","right","justify").contains(v);
                case "font-weight" -> Set.of("normal","bold","400","700").contains(v);
                case "font-style" -> Set.of("normal","italic").contains(v);
                case "text-decoration","text-decoration-line" -> Set.of("none","underline","line-through","underline line-through","line-through underline").contains(v);
                case "font-size" -> Set.of("12px","14px","16px","18px","20px","24px","28px","32px","36px","10pt","11pt","12pt","14pt","16pt","18pt","24pt").contains(v);
                case "font-family" -> Set.of("arial","calibri","times new roman","georgia","verdana","courier new","cambria","tahoma","garamond","segoe ui","trebuchet ms").contains(v);
                case "background-color" -> Set.of("#fff2a8","#d1fae5","#dbeafe","#fce7f3","#e9d5ff","#ffffff").contains(v);
                case "line-height" -> Set.of("1","1.15","1.5","2").contains(v);
                case "color" -> COLORS.contains(v);
                default -> false;
            };
            if(ok)result.add(k+":"+v);
        }
        return result.toString();
    }
    private static String escape(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;");}
}
