"""Original mesh reconstruction of the user-provided SkillSwap illustration.

Run: blender --background --python source/build_models.py
Coordinates in Blender: X right, Z up, -Y toward viewer. glTF converts to Y up.
All artwork is modeled, including text and avatar faces; no reference-image planes.
"""
import bpy, math, os, json, sys
from mathutils import Vector
from math import radians, sin, cos, pi

SOURCE=os.path.dirname(os.path.abspath(__file__))
OUT=os.path.join(os.path.dirname(SOURCE),'site')
MODELS=os.path.join(SOURCE,'model-parts')
os.makedirs(MODELS,exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)

def material(name, hexcolor, rough=.32, metallic=0, coat=.25):
    def linear(channel):
        value=channel/255
        return value/12.92 if value<=.04045 else ((value+.055)/1.055)**2.4
    m=bpy.data.materials.new(name); m.diffuse_color=tuple(linear(int(hexcolor[i:i+2],16)) for i in (0,2,4))+(1,)
    m.use_nodes=True; s=m.node_tree.nodes.get('Principled BSDF')
    s.inputs['Base Color'].default_value=m.diffuse_color
    s.inputs['Roughness'].default_value=rough; s.inputs['Metallic'].default_value=metallic
    if 'Coat Weight' in s.inputs:s.inputs['Coat Weight'].default_value=coat
    return m
white=material('Porcelain white','F8FBFF',.3)
ink=material('Midnight lettering','182135',.4)
muted=material('Slate secondary lettering','67788E',.5)
blue=material('Cobalt polished plastic','1556EE',.23,.06,.5)
blueedge=material('Blue edge','73B6FF',.25,.04,.45)
sky=material('Icy blue','C7E3FF',.28,.03,.4)
bluetint=material('Blue tile inset','E5F1FF',.42)
yellow=material('Sunflower polished plastic','FFC842',.26,.04,.5)
warm=material('Warm porcelain','FFFCF0',.32)
yellowtint=material('Butter tile inset','FFF2CA',.4)
yellowedge=material('Warm edge','FFD66D',.28,.05,.4)
green=material('Emerald chart','0AAF65',.28,.03)
greentint=material('Mint inset','D9F7EA',.4)
orange=material('Tangerine chart','FF801E',.28,.03)
dark=material('Editor navy','152235',.35,.05)
darkedge=material('Laptop graphite edge','34465E',.27,.18)
purple=material('Violet','8C75FF',.3)
cyan=material('Aqua','8BDEEC',.28)
salmon=material('Coral','FF7969',.28)
pink=material('Pink','FF77A9',.28)
skin=material('Warm skin','E8AD7C',.58,0,.05)
skinlight=material('Lighter warm skin','F1C29C',.58,0,.05)
hair=material('Soft black hair','232326',.62,0,.08)
hairbrown=material('Chestnut hair','483025',.54,0,.12)
hoodie=material('Charcoal hoodie','292E39',.68,0,0)
eye=material('Dark eyes','221A17',.35,0,.1)
mouth=material('Soft smile','A86250',.56)
red=material('Editor coral button','FF7369',.3)

roots=[]; exports={}
def root(name, loc=(0,0,0), rot=(0,0,0), parent=None):
    o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o)
    o.location=loc;o.rotation_euler=tuple(radians(v) for v in rot);o.parent=parent
    if parent is None:roots.append(o)
    return o
def attach(o,parent):o.parent=parent;return o
def finish(o,name,mat,parent):
    o.name=name
    if mat:o.data.materials.append(mat)
    attach(o,parent)
    return o
def box(name,loc,size,mat,parent,bevel=.08):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object
    o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=o.modifiers.new('Soft manufactured edges','BEVEL');mod.width=min(bevel,min(size)*.44);mod.segments=4
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for f in o.data.polygons:f.use_smooth=True
    mod=o.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL');mod.keep_sharp=True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return finish(o,name,mat,parent)
def sphere(name,loc,scale,mat,parent,segments=20,rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,location=loc)
    o=bpy.context.object;o.scale=scale
    for f in o.data.polygons:f.use_smooth=True
    return finish(o,name,mat,parent)
def disc(name,loc,radius,depth,mat,parent):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=radius,depth=depth,location=loc,rotation=(pi/2,0,0))
    o=bpy.context.object
    mod=o.modifiers.new('Rounded rim','BEVEL');mod.width=min(depth*.4,.025);mod.segments=3
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for f in o.data.polygons:f.use_smooth=True
    return finish(o,name,mat,parent)
def stroke(name,points,mat,parent,radius=.025):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=12;c.bevel_depth=radius;c.bevel_resolution=3
    sp=c.splines.new('POLY');sp.points.add(len(points)-1)
    for p,co in zip(sp.points,points):p.co=(*co,1)
    o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);return finish(o,name,mat,parent)
def text(name,content,loc,size,mat,parent,max_width=None,extrude=.0015):
    c=bpy.data.curves.new(name,'FONT');c.body=content;c.size=size;c.extrude=extrude;c.bevel_depth=.0006;c.resolution_u=3
    o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(pi/2,0,0)
    finish(o,name,mat,parent);bpy.context.view_layer.update()
    if max_width and o.dimensions.x>max_width:o.scale.x*=max_width/o.dimensions.x
    return o
def meshpoly(name,coords,mat,parent,depth=.03):
    # Front polygon in XZ; extrude in +Y for a true solid icon.
    n=len(coords);verts=[(x,-.01,z) for x,z in coords]+[(x,depth,z) for x,z in coords]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    m=bpy.data.meshes.new(name);m.from_pydata(verts,[],faces);m.update()
    o=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(o);finish(o,name,mat,parent)
    return o

def avatar(name,parent,center,gender):
    a=root(name,center,parent=parent);exports[name]=a
    disc(name+'_portrait_disk',(0,.03,.02),.54,.035,sky if gender=='boy' else yellowtint,a)
    # Real dimensional bust, neck, ears and face.
    sphere(name+'_shoulders',(0,-.10,-.29),(.37,.15,.23),hoodie if gender=='boy' else warm,a)
    sphere(name+'_neck',(0,-.22,-.13),(.105,.09,.16),skin if gender=='boy' else skinlight,a)
    if gender=='girl':
        sphere(name+'_long_hair_back',(0,-.10,.105),(.34,.17,.405),hairbrown,a)
        sphere(name+'_long_hair_left',(-.24,-.27,-.005),(.10,.10,.29),hairbrown,a)
        sphere(name+'_long_hair_right',(.24,-.25,-.015),(.10,.10,.30),hairbrown,a)
    sm=skin if gender=='boy' else skinlight
    sphere(name+'_face',(0,-.24,.08),(.235,.165,.295),sm,a)
    for x in (-.235,.235):sphere(name+'_ear', (x,-.23,.04),(.045,.045,.075),sm,a,16,10)
    if gender=='boy':
        sphere(name+'_hair_cap',(0,-.20,.30),(.27,.17,.15),hair,a)
        for i,(x,z,s) in enumerate([(-.23,.28,.09),(-.19,.35,.10),(-.10,.39,.105),(0,.40,.105),(.12,.37,.10),(.22,.31,.09),(-.17,.23,.08),(-.08,.29,.09),(.06,.31,.08),(.17,.27,.075)]):
            sphere(name+'_curl_'+str(i),(x,-.32,z),(s,.075,s*.85),hair,a,16,10)
        stroke(name+'_hoodie_seam',[(-.18,-.25,-.24),(0,-.28,-.38),(.18,-.25,-.24)],darkedge,a,.014)
        for x in (-.09,.09):stroke(name+'_hoodie_cord',[(x,-.272,-.28),(x*.8,-.28,-.43)],muted,a,.008)
    else:
        sphere(name+'_hair_crown',(0,-.17,.31),(.28,.14,.15),hairbrown,a)
        for side in (-1,1):
            sphere(name+'_hair_sweep',(side*.15,-.32,.28),(.14,.08,.105),hairbrown,a)
            stroke(name+'_hair_detail',[(side*.20,-.355,.28),(side*.25,-.34,.08),(side*.24,-.33,-.19)],hair,a,.007)
    for x in (-.085,.085):
        sphere(name+'_eye_white',(x,-.397,.10),(.045,.018,.037),white,a,16,10)
        sphere(name+'_eye',(x+.006,-.414,.10),(.020,.010,.027),eye,a,16,10)
        sphere(name+'_eye_glint',(x,-.423,.111),(.006,.004,.007),white,a,12,8)
        stroke(name+'_eyebrow',[(x-.035,-.404,.17),(x,-.411,.18),(x+.031,-.404,.169)],hair if gender=='boy' else hairbrown,a,.011)
    sphere(name+'_nose',(.009,-.420,.022),(.032,.031,.048),sm,a,16,10)
    stroke(name+'_smile',[(-.059,-.394,-.068),(-.025,-.414,-.082),(.012,-.417,-.084),(.052,-.399,-.065)],mouth,a,.008)
    return a

def chart_icon(parent,name,x,z,color,tint):
    tile=root(name,(x,-.205,z),parent=parent);exports[name]=tile
    box(name+'_inset',(0,0,0),(.78,.045,.71),tint,tile,.09)
    for i,h in enumerate((.19,.33,.49)):
        box(name+'_bar_'+str(i),(-.22+i*.21,-.055,-.20+h/2),(.13,.065,h),color,tile,.025)
    return tile
def code_icon(parent,name,x,z):
    tile=root(name,(x,-.205,z),parent=parent);exports[name]=tile
    box(name+'_inset',(0,0,0),(.78,.045,.71),sky,tile,.09)
    text(name+'_glyph','</>',(-.29,-.045,-.12),.4,blue,tile,.62)
    return tile
def palette_icon(parent,name,x,z):
    tile=root(name,(x,-.205,z),parent=parent);exports[name]=tile
    box(name+'_inset',(0,0,0),(.78,.045,.71),yellowtint,tile,.09)
    # Raised palette outline and paint wells.
    pts=[(.24*cos(i*2*pi/40),-.06,.23*sin(i*2*pi/40)) for i in range(41)]
    stroke(name+'_outline',pts,ink,tile,.018)
    for i in range(5):
        t=.25+i*.63;disc(name+'_paintwell',(.16*cos(t),-.08,.16*sin(t)),.027,.02,ink,tile)
    return tile

def profile(name,loc,angle,person,gender):
    p=root(name,loc,(0,angle,-4 if gender=='boy' else 4));p['illustrative']='Fictional reference artwork, not a live public profile.'
    edge=blueedge if gender=='boy' else yellowedge;tint=bluetint if gender=='boy' else yellowtint
    teaches, learns = ('Python', 'Figma') if gender == 'boy' else ('Figma', 'Python')
    box(name+'_colored_edge',(0,.025,0),(3.90,.16,4.78),edge,p,.15)
    box(name+'_porcelain_face',(0,-.07,.015),(3.80,.15,4.69),white if gender=='boy' else warm,p,.14)
    avatar('avatar_'+person.lower(),p,(-1.10,-.17,1.43),gender)
    text(name+'_name',person,(-.38,-.17,1.60),.37,ink,p,1.9)
    text(name+'_example','Illustrative match',(-.38,-.17,1.21),.225,muted,p,2.05)
    box(name+'_divider',(.56,-.161,.93),(2.30,.012,.015),sky if gender=='boy' else yellowtint,p,.003)
    text(name+'_teach_label','Can teach',(-1.57,-.17,.50),.225,muted,p,3)
    box(name+'_teach_row',(0,-.17,-.03),(3.27,.045,.89),tint,p,.08)
    if gender=='boy':code_icon(p,'arsen_code_inset',-1.08,-.03)
    else:palette_icon(p,'aida_palette_inset',-1.08,-.03)
    text(name+'_teach_skill',teaches,(-.49,-.215,-.14),.31,ink,p,1.98)
    text(name+'_learn_label','Wants to learn',(-1.57,-.17,-.89),.225,muted,p,3)
    box(name+'_learn_row',(0,-.17,-1.43),(3.27,.045,.89),tint,p,.08)
    if gender=='boy':palette_icon(p,'arsen_figma_inset',-1.08,-1.43)
    else:code_icon(p,'aisha_python_inset',-1.08,-1.43)
    text(name+'_learn_skill',learns,(-.49,-.215,-1.54),.31,ink,p,1.98)
    return p

# Backing clusters first; front cards are deliberately offset in depth.
lap=root('laptop',(-3.1,.48,-2.0),(0,-9,-5))
box('laptop_back_shell',(0,.08,.75),(4.7,.23,3.1),darkedge,lap,.14)
box('editor_screen',(0,-.06,.79),(4.43,.035,2.85),dark,lap,.10)
box('editor_header',(0,-.09,2.01),(4.27,.025,.34),darkedge,lap,.05)
for x,m in [(-1.88,red),(-1.60,yellow),(-1.32,green)]:disc('window_control',(x,-.12,2.02),.07,.025,m,lap)
for row in range(7):
    z=1.55-row*.29
    x=-1.84+(row%3)*.18
    for col in range(2+(row%2)):
        w=[.52,.79,.47,.67][(row+col)%4]
        box('code_syntax_bar',(x+w/2,-.105,z),(w,.028,.065),[blue,purple,yellow,muted][(row+col)%4],lap,.018)
        x+=w+.1
base=box('laptop_keyboard_base',(0,-.68,-.92),(5.05,2.38,.16),sky,lap,.09)
for row in range(3):
    for col in range(11):box('keyboard_key',(-1.96+col*.39,-.08-row*.27,-.817),(.30,.21,.025),blueedge,lap,.035)
box('trackpad',(0,-1.35,-.82),(1.42,.60,.015),bluetint,lap,.06)
box('laptop_front_lip',(0,-1.87,-.925),(4.7,.035,.08),blueedge,lap,.015)

folder=root('design_folder',(3.0,.50,-.80),(0,7,5))
box('folder_back',(0,.15,.36),(4.7,.19,5.1),yellowedge,folder,.14)
box('folder_tab',(-1.17,.12,3.00),(1.85,.18,.52),yellowedge,folder,.12)
box('folder_front',(0,-.02,-.90),(4.96,.16,2.47),yellowtint,folder,.15)
box('folder_front_edge',(0,.04,-.91),(5.04,.13,2.55),yellow,folder,.16)

arsen=profile('profile_arsen',(-2.45,-.12,1.22),-8,'Arsen','boy')
# Keep the node name for the existing scroll choreography and hit tests.
aisha=profile('profile_aida',(2.65,-.20,.54),8,'Aisha','girl')

message=root('message_tile',(-2.0,-1.10,-2.23),(0,-8,-2))
box('message_porcelain',(0,0,0),(2.17,.14,1.08),white,message,.12)
for i,w in enumerate((1.55,1.33,.70)):box('message_line_'+str(i),(-.78+w/2,-.09,.27-i*.25),(w,.028,.08),blueedge,message,.03)

code=root('code_tile',(-.77,-.37,-1.45),(0,-10,-5))
box('code_tile_edge',(0,.02,0),(1.22,.20,1.22),blueedge,code,.13)
box('code_tile_face',(0,-.04,0),(1.15,.20,1.15),blue,code,.12)
text('code_tile_symbol','</>',(-.43,-.16,-.20),.58,white,code,.91,.008)

figma=root('figma_tile',(4.70,-.75,-.07),(0,13,9))
box('figma_shell',(0,0,0),(1.18,.20,1.18),darkedge,figma,.12)
box('figma_face',(0,-.07,0),(1.10,.14,1.10),dark,figma,.11)
for label,x,z,mat in [('top_left',-.13,.27,salmon),('top_right',.13,.27,pink),('middle_left',-.13,.01,purple),('middle_right',.13,.01,cyan),('bottom_left',-.13,-.25,green)]:
    # Rounded capsule shape with real depth.
    box('figma_'+label,(x,-.18,z),(.27,.075,.26),mat,figma,.11)

im=root('image_tile',(2.02,-1.0,-2.42),(0,6,0))
box('image_tile_glass',(0,0,0),(2.23,.075,1.48),bluetint,im,.03)
stroke('selection_outline',[(-1.14,-.055,-.77),(1.14,-.055,-.77),(1.14,-.055,.77),(-1.14,-.055,.77),(-1.14,-.055,-.77)],blue,im,.012)
for x in (-1.14,1.14):
    for z in (-.77,.77):disc('selection_handle',(x,-.07,z),.075,.04,blue,im)
disc('image_sun',(.40,-.08,.35),.17,.025,blueedge,im)
mt=meshpoly('image_mountains',[(-.94,-.53),(-.31,.32),(.12,-.22),(.39,.03),(.94,-.53)],blueedge,im,.045);mt.location.y=-.10

typo=root('typography_tile',(4.06,-.76,-2.17),(0,8,0))
box('typography_porcelain',(0,0,0),(1.50,.18,1.49),warm,typo,.13)
text('typography_Aa','Aa',(-.58,-.12,-.31),.93,ink,typo,1.15,.018)

pal=root('palette_tile',(3.52,-1.30,-3.51),(0,-13,-2))
box('palette_porcelain',(0,0,0),(3.15,.18,.90),white,pal,.16)
for i,m in enumerate((blue,cyan,orange,purple)):disc('palette_swatch_'+str(i),(-1.12+i*.75,-.13,0),.24,.06,m,pal)

arrows=root('exchange_arrows')
def arrow(name,points,mat):
    a=root(name,parent=arrows);exports[name]=a
    stroke(name+'_shaft',points,mat,a,.055)
    end=Vector(points[-1]);prev=Vector(points[-3]);direction=(end-prev).normalized();side=Vector((direction.z,0,-direction.x))
    pts=[tuple(end-direction*.35+side*.23),tuple(end),tuple(end-direction*.35-side*.23)]
    stroke(name+'_head',pts,mat,a,.065)
    return a
arrow('arrow_blue',[(-.53+2.30*i/36,.18,2.82+.68*sin(pi*i/36)) for i in range(37)],blue)
arrow('arrow_yellow',[(1.15-2.1*i/36,-.10,-2.35-.60*sin(pi*i/36)) for i in range(37)],yellow)

# Keep a useful native file with camera and studio illumination; these do not export.
world=bpy.context.scene.world;world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.76,.82,.90,1);world.node_tree.nodes['Background'].inputs[1].default_value=.65
def area(name,loc,power,size,color):
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.name=name;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.data.color=color;o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
area('Large softbox',(-6,-10,10),1100,8,(.83,.91,1))
area('Warm fill',(7,-5,4),800,6,(1,.9,.72))
area('Rim',(2,5,8),1200,5,(.72,.85,1))
bpy.ops.object.camera_add(location=(0,-25,3.3));cam=bpy.context.object;cam.name='Artwork camera';cam.rotation_euler=(Vector((0,0,-.15))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=13.3;bpy.context.scene.camera=cam
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=24;scene.render.resolution_x=1400;scene.render.resolution_y=1050;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.film_transparent=True
scene.view_settings.view_transform='AgX'

# Apply scale/convert all curves (including bevel strokes/text) on export copies via exporter.
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SOURCE,'exchange.blend'))
# glTF contains actual mesh text/icons; native .blend keeps editable FONT/CURVE data.
bpy.ops.object.select_all(action='DESELECT')
convertibles=[o for o in bpy.context.scene.objects if o.type in {'CURVE','FONT'}]
for o in convertibles:o.select_set(True)
if convertibles:
    bpy.context.view_layer.objects.active=convertibles[0]
    bpy.ops.object.convert(target='MESH')
def descendants(o):return [o]+list(o.children_recursive)
def export(path,objects,center=False):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    kwargs=dict(filepath=path,export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_cameras=False,export_lights=False,export_extras=True,export_materials='EXPORT')
    bpy.ops.export_scene.gltf(**kwargs)
export(os.path.join(OUT,'models','exchange.glb'),[c for r in roots for c in descendants(r)])
for r in roots+list(exports.values()):
    # Root position removed only for individual assets; local child transforms preserved.
    oldparent=r.parent;oldmatrix=r.matrix_world.copy();local=r.matrix_basis.copy()
    r.parent=None;r.location=(0,0,0);r.rotation_euler=(0,0,0);r.scale=(1,1,1)
    export(os.path.join(MODELS,r.name+'.glb'),descendants(r))
    r.parent=oldparent;r.matrix_basis=local
bpy.context.view_layer.update()
triangles=0
deps=bpy.context.evaluated_depsgraph_get()
for o in bpy.context.scene.objects:
    if o.type in {'MESH','CURVE','FONT'}:
        ev=o.evaluated_get(deps);mesh=ev.to_mesh();mesh.calc_loop_triangles();triangles+=len(mesh.loop_triangles);ev.to_mesh_clear()
corners=[o.matrix_world@Vector(c) for o in bpy.context.scene.objects if o.type in {'MESH','CURVE','FONT'} for c in o.bound_box]
bounds={'min':[min(p[i] for p in corners) for i in range(3)],'max':[max(p[i] for p in corners) for i in range(3)]}
files = ['exchange.glb'] + [r.name + '.glb' for r in roots + list(exports.values())]
manifest={'coordinate_system':'glTF: X right, Y up, Z toward viewer. Standalone GLBs centered on their root; rotations cleared.','roots':[r.name for r in roots],'extras':list(exports),'triangles':triangles,'blender_bounds':bounds,'files':{f:os.path.getsize(os.path.join(OUT,'models',f) if f == 'exchange.glb' else os.path.join(MODELS,f)) for f in sorted(files)},'source':'Original procedural reconstruction of user-provided illustration; no reference textures or copied model assets.'}
with open(os.path.join(MODELS,'manifest.json'),'w') as f:json.dump(manifest,f,indent=2)
print('MODEL_MANIFEST',json.dumps(manifest))
if '--export-only' not in sys.argv:
    scene.render.filepath=os.path.join(SOURCE,'model-preview.png')
    bpy.ops.render.render(write_still=True)
